import crypto from "node:crypto";
import { CapabilityProof, nowUtc } from "../../contracts/index.js";

export type MetaErrorCategory =
  | "auth_required"
  | "token_invalid"
  | "permission_missing"
  | "rate_limited"
  | "content_unavailable"
  | "provider_unavailable";

export interface MetaReadResult<T> {
  ok: boolean;
  data: T | null;
  errorCategory: MetaErrorCategory | null;
  reason: string;
}

const META_GRAPH_VERSION = "v26.0";

function mapMetaGraphError(status: number, body: unknown): { category: MetaErrorCategory; message: string } {
  const errObj =
    typeof body === "object" && body !== null && "error" in body
      ? (body as { error?: { code?: number; message?: string } }).error
      : undefined;

  const code = errObj?.code;
  const msg = errObj?.message ?? `Meta Graph HTTP ${status}`;

  if (code === 190 || status === 401) {
    return { category: "token_invalid", message: msg };
  }
  if (code === 10 || code === 200 || status === 403) {
    return { category: "permission_missing", message: msg };
  }
  if (code === 4 || code === 17 || code === 613 || status === 429) {
    return { category: "rate_limited", message: msg };
  }
  if (status === 404) {
    return { category: "content_unavailable", message: msg };
  }
  return { category: "provider_unavailable", message: msg };
}

/**
 * Read-only Meta Ads Insights query (P2). Never logs or echoes access tokens (O04).
 */
export async function fetchMetaAccountInsights(params: {
  accountId: string;
  accessToken: string;
  datePreset?: string;
  fetchImpl?: typeof fetch;
}): Promise<MetaReadResult<Array<Record<string, unknown>>>> {
  if (!params.accessToken.trim()) {
    return {
      ok: false,
      data: null,
      errorCategory: "auth_required",
      reason: "META_SYSTEM_USER_TOKEN no configurado.",
    };
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const normalizedId = params.accountId.startsWith("act_")
    ? params.accountId
    : `act_${params.accountId}`;
  const preset = params.datePreset ?? "last_7d";
  const url = `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(normalizedId)}/insights?fields=campaign_id,campaign_name,spend,impressions,clicks,actions&date_preset=${encodeURIComponent(preset)}`;

  let res: Response;
  try {
    res = await fetchFn(url, {
      method: "GET",
      headers: { authorization: `Bearer ${params.accessToken}` },
    });
  } catch (err) {
    return {
      ok: false,
      data: null,
      errorCategory: "provider_unavailable",
      reason: `Error de red llamando a Meta Graph API: ${err instanceof Error ? err.message : "unknown"}`,
    };
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    const mapped = mapMetaGraphError(res.status, body);
    return {
      ok: false,
      data: null,
      errorCategory: mapped.category,
      reason: mapped.message,
    };
  }

  const rows =
    typeof body === "object" && body !== null && "data" in body && Array.isArray((body as { data: unknown }).data)
      ? ((body as { data: Array<Record<string, unknown>> }).data)
      : [];

  return {
    ok: true,
    data: rows,
    errorCategory: null,
    reason: "",
  };
}

/**
 * Executes a minimal verified read against Meta Graph API and produces an O05 CapabilityProof.
 */
export async function verifyMetaReadCapability(params: {
  workspaceId: string;
  businessId: string;
  connectionId: string;
  actor: string;
  accessToken: string;
  targetAccountId: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: boolean; proof: CapabilityProof | null; errorCategory: MetaErrorCategory | null; reason: string }> {
  if (!params.accessToken.trim()) {
    return {
      ok: false,
      proof: null,
      errorCategory: "auth_required",
      reason: "Token de Meta ausente.",
    };
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const url = `https://graph.facebook.com/${META_GRAPH_VERSION}/me/adaccounts?fields=id,account_status,currency&limit=25`;

  let res: Response;
  try {
    res = await fetchFn(url, {
      method: "GET",
      headers: { authorization: `Bearer ${params.accessToken}` },
    });
  } catch (err) {
    return {
      ok: false,
      proof: null,
      errorCategory: "provider_unavailable",
      reason: `Error de red en verificación Meta: ${err instanceof Error ? err.message : "unknown"}`,
    };
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    const mapped = mapMetaGraphError(res.status, body);
    return {
      ok: false,
      proof: null,
      errorCategory: mapped.category,
      reason: mapped.message,
    };
  }

  const accounts =
    typeof body === "object" && body !== null && "data" in body && Array.isArray((body as { data: unknown }).data)
      ? ((body as { data: Array<{ id?: string }> }).data)
      : [];

  const normalizedTarget = params.targetAccountId.startsWith("act_")
    ? params.targetAccountId
    : `act_${params.targetAccountId}`;

  const found = accounts.some((a) => a.id === normalizedTarget || a.id === params.targetAccountId);
  if (!found) {
    return {
      ok: false,
      proof: null,
      errorCategory: "permission_missing",
      reason: `La cuenta ${normalizedTarget} no aparece entre los activos autorizados del token.`,
    };
  }

  const now = new Date();
  const reviewDue = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const ts = nowUtc();

  const proof: CapabilityProof = {
    id: `proof_${crypto.randomUUID().slice(0, 12)}`,
    workspace_id: params.workspaceId,
    schema_version: "1.0",
    created_at: ts,
    updated_at: ts,
    created_by: params.actor,
    business_id: params.businessId,
    connection_id: params.connectionId,
    operation_key: "meta.accounts.read",
    surface: "api",
    entity_scope: [normalizedTarget],
    provider_version: META_GRAPH_VERSION,
    tested_at: ts,
    review_due_at: reviewDue,
    evidence_ids: [`meta_read_verify_${ts}`],
    result: "passed",
  };

  return {
    ok: true,
    proof,
    errorCategory: null,
    reason: "Lectura mínima de cuentas Meta verificada.",
  };
}
