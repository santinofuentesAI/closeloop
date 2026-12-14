import crypto from "node:crypto";
import http from "node:http";
import { MarketingStore } from "../../workflows/store.js";
import { createMcpHandler, JsonRpcRequest } from "./local-server.js";

/**
 * Encrypts per-tenant external credentials (e.g. Stripe, Twilio, Meta tokens) with AES-256-GCM.
 */
export function encryptTenantSecret(plaintext: string, masterKey32Bytes: Buffer): string {
  if (masterKey32Bytes.length !== 32) {
    throw new Error("Master key must be exactly 32 bytes for AES-256-GCM.");
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", masterKey32Bytes, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

/**
 * Decrypts per-tenant encrypted credentials produced by encryptTenantSecret.
 */
export function decryptTenantSecret(sealed: string, masterKey32Bytes: Buffer): string {
  if (masterKey32Bytes.length !== 32) {
    throw new Error("Master key must be exactly 32 bytes for AES-256-GCM.");
  }
  const parts = sealed.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error("Invalid encrypted secret format.");
  }
  const iv = Buffer.from(parts[0], "base64url");
  const tag = Buffer.from(parts[1], "base64url");
  const ciphertext = Buffer.from(parts[2], "base64url");
  const decipher = crypto.createDecipheriv("aes-256-gcm", masterKey32Bytes, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

interface BucketState {
  tokens: number;
  lastRefillMs: number;
}

/**
 * Simple in-memory per-tenant Token Bucket rate limiter preventing runaway LLM tool loops.
 */
export class TenantTokenBucket {
  private readonly buckets = new Map<string, BucketState>();

  constructor(
    private readonly capacity = 60,
    private readonly refillPerSecond = 2
  ) {}

  consume(tenantKey: string, nowMs = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
    const existing = this.buckets.get(tenantKey) ?? {
      tokens: this.capacity,
      lastRefillMs: nowMs,
    };
    const elapsedSec = Math.max(0, (nowMs - existing.lastRefillMs) / 1000);
    const replenished = Math.min(this.capacity, existing.tokens + elapsedSec * this.refillPerSecond);
    if (replenished < 1) {
      this.buckets.set(tenantKey, { tokens: replenished, lastRefillMs: nowMs });
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((1 - replenished) / this.refillPerSecond)),
      };
    }
    this.buckets.set(tenantKey, { tokens: replenished - 1, lastRefillMs: nowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

export interface HttpMcpGatewayOptions {
  store: MarketingStore;
  /** Map from bearer token -> workspaceId (multi-tenant isolation per request). */
  tenantTokens: Record<string, string>;
  port?: number;
  host?: string;
  rateLimitCapacity?: number;
  fetchImpl?: typeof fetch;
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function resolveTenantFromAuth(
  authHeader: string | undefined,
  tenantTokens: Record<string, string>
): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const supplied = match?.[1]?.trim();
  if (!supplied) return null;
  for (const [token, workspaceId] of Object.entries(tenantTokens)) {
    if (token && constantTimeEquals(supplied, token)) {
      return workspaceId;
    }
  }
  return null;
}

/**
 * Multi-tenant Streamable HTTP JSON-RPC MCP gateway supporting Bearer token tenant
 * resolution, per-tenant token bucket throttling (429), and isolated MarketingStore handlers.
 */
export function createHttpMcpServer(options: HttpMcpGatewayOptions): http.Server {
  const limiter = new TenantTokenBucket(options.rateLimitCapacity ?? 60, 2);
  const handlerCache = new Map<string, ReturnType<typeof createMcpHandler>>();

  const getHandler = (workspaceId: string) => {
    let h = handlerCache.get(workspaceId);
    if (!h) {
      h = createMcpHandler(options.store, {
        workspaceId,
        fetchImpl: options.fetchImpl,
      });
      handlerCache.set(workspaceId, h);
    }
    return h;
  };

  return http.createServer(async (req, res) => {
    const urlPath = (req.url ?? "/").split("?")[0];

    if (req.method === "GET" && urlPath === "/healthz") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", server: "zokral-mcp-http" }));
      return;
    }

    if (req.method !== "POST" || urlPath !== "/mcp") {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Not found" }));
      return;
    }

    const workspaceId = resolveTenantFromAuth(req.headers.authorization, options.tenantTokens);
    if (!workspaceId) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized: invalid or missing Bearer token" }));
      return;
    }

    const rate = limiter.consume(workspaceId);
    if (!rate.allowed) {
      res.writeHead(429, {
        "Content-Type": "application/json",
        "Retry-After": String(rate.retryAfterSeconds),
      });
      res.end(
        JSON.stringify({
          error: "rate_limited",
          retry_after_seconds: rate.retryAfterSeconds,
        })
      );
      return;
    }

    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const rawBody = Buffer.concat(chunks).toString("utf8");

    let rpcReq: JsonRpcRequest;
    try {
      rpcReq = JSON.parse(rawBody) as JsonRpcRequest;
    } catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error" },
        })
      );
      return;
    }

    const rpcRes = await getHandler(workspaceId)(rpcReq);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(rpcRes ? JSON.stringify(rpcRes) : "");
  });
}
