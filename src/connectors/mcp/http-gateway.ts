import crypto from "node:crypto";
import http from "node:http";
import { AgentCrm } from "../../crm/agent-crm.js";
import { contactToken } from "../../crm/contact-token.js";
import { processWhatsappInbound } from "../../crm/whatsapp-intake.js";
import { MarketingStore } from "../../workflows/store.js";
import { sanitizeUntrustedText } from "../apify/research.js";
import { handleTwilioInboundVoice, verifyTwilioSignature } from "../twilio/voice-and-messaging.js";
import { processStripeWebhookEvent } from "../webhooks/live-events.js";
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

export interface HttpWebhookRoutingOptions {
  /** Fallback workspaceId when webhook requests specify business_id without explicit workspace_id. */
  defaultWorkspaceId?: string;
  /** Default businessId when webhook payloads omit business_id query param/field. */
  defaultBusinessId?: string;
  /** Strict multi-tenant routing map: business_id -> workspace_id (G01). */
  businessWorkspaceMap?: Record<string, string>;
  stripeWebhookSecret?: string;
  twilioAuthToken?: string;
  whatsappVerifyToken?: string;
  publicBaseUrl?: string;
}

export interface HttpMcpGatewayOptions {
  store: MarketingStore;
  /** Map from bearer token -> workspaceId (multi-tenant isolation per request). */
  tenantTokens: Record<string, string>;
  port?: number;
  host?: string;
  rateLimitCapacity?: number;
  fetchImpl?: typeof fetch;
  webhooks?: HttpWebhookRoutingOptions;
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function readRawRequestBody(req: http.IncomingMessage, maxBytes = 1_048_576): Promise<string> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error("payload_too_large");
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parseFlexiblePayload(
  rawBody: string,
  contentType: string | undefined
): Record<string, string> {
  const trimmed = rawBody.trim();
  if (!trimmed) return {};
  const isForm = (contentType ?? "").toLowerCase().includes("application/x-www-form-urlencoded");
  if (!isForm && (trimmed.startsWith("{") || trimmed.startsWith("["))) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "string") out[k] = v;
        else if (typeof v === "number" || typeof v === "boolean") out[k] = String(v);
      }
      return out;
    } catch {
      return {};
    }
  }
  const params = new URLSearchParams(rawBody);
  const out: Record<string, string> = {};
  for (const [k, v] of params.entries()) {
    out[k] = v;
  }
  return out;
}

function resolveWebhookTenantScope(
  reqUrl: URL,
  bodyFields: Record<string, string>,
  reqHeaders: http.IncomingHttpHeaders,
  webhooks?: HttpWebhookRoutingOptions
): { workspaceId: string; businessId: string } | null {
  const headerBiz =
    typeof reqHeaders["x-zokral-business-id"] === "string"
      ? reqHeaders["x-zokral-business-id"]
      : undefined;
  const headerWs =
    typeof reqHeaders["x-zokral-workspace-id"] === "string"
      ? reqHeaders["x-zokral-workspace-id"]
      : undefined;

  const businessId = (
    bodyFields.business_id ||
    reqUrl.searchParams.get("business_id") ||
    headerBiz ||
    webhooks?.defaultBusinessId ||
    ""
  ).trim();

  if (!businessId) return null;

  const mappedWorkspace = webhooks?.businessWorkspaceMap?.[businessId];
  const explicitWorkspace = (
    bodyFields.workspace_id ||
    reqUrl.searchParams.get("workspace_id") ||
    headerWs ||
    ""
  ).trim();

  // If a strict businessWorkspaceMap exists, enforce its workspace mapping (G01).
  if (mappedWorkspace && explicitWorkspace && mappedWorkspace !== explicitWorkspace) {
    return null;
  }

  const workspaceId = (mappedWorkspace || explicitWorkspace || webhooks?.defaultWorkspaceId || "").trim();
  if (!workspaceId) return null;
  return { workspaceId, businessId };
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
 * resolution, per-tenant token bucket throttling (429), isolated MarketingStore handlers,
 * and live HTTP webhook endpoints (/lead, /webhooks/stripe, /webhooks/twilio, /webhooks/whatsapp).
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
    const hostHeader = req.headers.host || "localhost";
    const parsedUrl = new URL(req.url ?? "/", `http://${hostHeader}`);
    const urlPath = parsedUrl.pathname;

    if (req.method === "GET" && urlPath === "/healthz") {
      sendJson(res, 200, { status: "ok", server: "zokral-mcp-http" });
      return;
    }

    if (req.method === "GET" && urlPath === "/webhooks/whatsapp") {
      const mode = parsedUrl.searchParams.get("hub.mode");
      const token = parsedUrl.searchParams.get("hub.verify_token") ?? "";
      const challenge = parsedUrl.searchParams.get("hub.challenge") ?? "";
      const expected = options.webhooks?.whatsappVerifyToken ?? process.env.WHATSAPP_VERIFY_TOKEN ?? "";
      if (mode === "subscribe" && expected && constantTimeEquals(token, expected)) {
        res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(challenge);
        return;
      }
      sendJson(res, 403, { error: "whatsapp_verify_token_mismatch" });
      return;
    }

    if (
      req.method === "POST" &&
      (urlPath === "/lead" ||
        urlPath === "/webhooks/stripe" ||
        urlPath === "/webhooks/twilio" ||
        urlPath === "/webhooks/whatsapp")
    ) {
      let rawBody: string;
      try {
        rawBody = await readRawRequestBody(req);
      } catch {
        sendJson(res, 413, { error: "payload_too_large" });
        return;
      }

      const fields = parseFlexiblePayload(rawBody, req.headers["content-type"]);
      const scope = resolveWebhookTenantScope(parsedUrl, fields, req.headers, options.webhooks);
      if (!scope) {
        sendJson(res, 400, {
          error: "missing_or_invalid_tenant_scope",
          detail: "business_id y workspace_id válidos son obligatorios (G01).",
        });
        return;
      }

      if (urlPath === "/lead") {
        const rawContact = (fields.phone || fields.email || fields.contact_reference || "").trim();
        if (!rawContact) {
          sendJson(res, 400, { error: "phone, email o contact_reference es obligatorio." });
          return;
        }
        const safeName = sanitizeUntrustedText((fields.name ?? "").slice(0, 120));
        const safeNotes = sanitizeUntrustedText((fields.notes ?? "").slice(0, 500));
        const utmSource = (fields.utm_source || "landing_page").trim();
        const utmContent = (fields.utm_content || "").trim();
        const utmCampaign = (fields.utm_campaign || "").trim();
        const token = contactToken(scope.businessId, rawContact);
        const idempKey = crypto
          .createHash("sha256")
          .update(`http_lead:${scope.workspaceId}:${scope.businessId}:${token}:${utmContent}`)
          .digest("hex")
          .slice(0, 24);

        const crm = new AgentCrm(options.store);
        const sourceIds = [utmSource];
        if (utmContent) sourceIds.push(utmContent);

        const intake = crm.intakeLead({
          workspaceId: scope.workspaceId,
          businessId: scope.businessId,
          actor: "http:landing_lead_form",
          providerLeadId: null,
          contactReference: token,
          sourceIds,
          campaignIds: utmCampaign ? [utmCampaign] : [],
          consentBasis: "web_lead_form_submission",
          selfReportedAttribution: utmContent || utmSource,
          idempotencyKey: `lead_${idempKey}`,
        });

        if (safeName || safeNotes || utmContent) {
          crm.transitionLeadStatus({
            workspaceId: scope.workspaceId,
            businessId: scope.businessId,
            leadId: intake.lead.id,
            newStatus: "validated",
            actor: "http:landing_lead_form",
            evidenceReference: `http_form:${intake.lead.id}`,
            idempotencyKey: `validate_${idempKey}`,
            qualificationNotes: {
              ...(safeName ? { contact_alias: safeName } : {}),
              ...(safeNotes ? { inquiry_notes: safeNotes } : {}),
              ...(utmContent ? { utm_content: utmContent } : {}),
              utm_source: utmSource,
            },
          });
        }

        sendJson(res, 201, {
          ok: true,
          lead_id: intake.lead.id,
          contact_token: token,
          deduplicated: intake.deduplicated,
          attributed_utm_content: utmContent || null,
        });
        return;
      }

      if (urlPath === "/webhooks/stripe") {
        const sigHeader =
          typeof req.headers["stripe-signature"] === "string"
            ? req.headers["stripe-signature"]
            : "";
        const result = processStripeWebhookEvent(options.store, {
          workspaceId: scope.workspaceId,
          businessId: scope.businessId,
          rawBody,
          signatureHeader: sigHeader,
          webhookSecret: options.webhooks?.stripeWebhookSecret,
          leadId: fields.lead_id || parsedUrl.searchParams.get("lead_id") || null,
        });
        const statusCode =
          result.status === "invalid_signature"
            ? 401
            : result.status === "invalid_payload"
              ? 400
              : 200;
        sendJson(res, statusCode, result);
        return;
      }

      if (urlPath === "/webhooks/twilio") {
        const twilioToken = (
          options.webhooks?.twilioAuthToken ??
          process.env.TWILIO_AUTH_TOKEN ??
          ""
        ).trim();
        const twilioSig =
          typeof req.headers["x-twilio-signature"] === "string"
            ? req.headers["x-twilio-signature"]
            : "";
        if (twilioToken) {
          const fullUrl = options.webhooks?.publicBaseUrl
            ? `${options.webhooks.publicBaseUrl.replace(/\/$/, "")}${req.url ?? "/webhooks/twilio"}`
            : `${parsedUrl.protocol}//${hostHeader}${req.url ?? "/webhooks/twilio"}`;
          if (!verifyTwilioSignature(twilioToken, fullUrl, fields, twilioSig)) {
            sendJson(res, 403, { error: "invalid_twilio_signature" });
            return;
          }
        }
        const voiceResult = handleTwilioInboundVoice(options.store, {
          workspaceId: scope.workspaceId,
          businessId: scope.businessId,
          fromNumber: fields.From || fields.from || "",
          callSid: fields.CallSid || fields.call_sid || "",
          speechResult: fields.SpeechResult || fields.speech_result || null,
          digits: fields.Digits || fields.digits || null,
        });
        res.writeHead(voiceResult.status === "invalid_input" ? 400 : 200, {
          "Content-Type": "application/xml; charset=utf-8",
        });
        res.end(voiceResult.twiml);
        return;
      }

      if (urlPath === "/webhooks/whatsapp") {
        let fromRef = fields.from || fields.From || fields.phone || "";
        let msgText = fields.message_text || fields.Body || fields.text || "";
        let msgId = fields.message_id || null;
        let ctwaClid = fields.ctwa_clid || null;
        const utmSource = fields.utm_source || "whatsapp_webhook";
        const campaignId = fields.utm_content || fields.campaign_id || null;

        try {
          const rawJson = JSON.parse(rawBody) as {
            entry?: Array<{
              changes?: Array<{
                value?: {
                  messages?: Array<{
                    from?: string;
                    id?: string;
                    text?: { body?: string };
                    referral?: { ctwa_clid?: string };
                  }>;
                };
              }>;
            }>;
          };
          const waMsg = rawJson.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
          if (waMsg) {
            fromRef = waMsg.from ?? fromRef;
            msgText = waMsg.text?.body ?? msgText;
            msgId = waMsg.id ?? msgId;
            ctwaClid = waMsg.referral?.ctwa_clid ?? ctwaClid;
          }
        } catch {
          // Form-urlencoded or flat payload already parsed in fields
        }

        const waResult = processWhatsappInbound(options.store, {
          workspaceId: scope.workspaceId,
          businessId: scope.businessId,
          fromPhoneOrRef: fromRef,
          messageText: msgText,
          messageId: msgId,
          ctwaClid,
          utmSource,
          campaignId,
        });
        sendJson(res, waResult.status === "invalid_input" ? 400 : 200, waResult);
        return;
      }
    }

    if (req.method !== "POST" || urlPath !== "/mcp") {
      sendJson(res, 404, { error: "Not found" });
      return;
    }

    const workspaceId = resolveTenantFromAuth(req.headers.authorization, options.tenantTokens);
    if (!workspaceId) {
      sendJson(res, 401, { error: "Unauthorized: invalid or missing Bearer token" });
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

    let rawBody: string;
    try {
      rawBody = await readRawRequestBody(req);
    } catch {
      sendJson(res, 413, { error: "payload_too_large" });
      return;
    }

    let rpcReq: JsonRpcRequest;
    try {
      rpcReq = JSON.parse(rawBody) as JsonRpcRequest;
    } catch {
      sendJson(res, 400, {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error" },
      });
      return;
    }

    const rpcRes = await getHandler(workspaceId)(rpcReq);
    if (rpcRes) {
      sendJson(res, 200, rpcRes);
    } else {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end("");
    }
  });
}
