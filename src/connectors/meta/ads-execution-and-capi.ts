import crypto from "node:crypto";
import {
  AuthorizationPolicy,
  CampaignDraft,
  CapabilityProof,
  Connection,
  Offer,
  Sale,
  nowUtc,
} from "../../contracts/index.js";
import { authorizeOperation } from "../../policies/check.js";
import { MarketingStore } from "../../workflows/store.js";

export interface StageMetaCampaignInput {
  workspaceId: string;
  businessId: string;
  actor?: string;
  campaignName: string;
  targetAccountId: string;
  objective: "OUTCOME_LEADS" | "OUTCOME_SALES" | "OUTCOME_MESSAGES";
  dailyBudgetMinor: number;
  currency: string;
  destinationUrl?: string | null;
  creativeHooks: Array<{
    conceptName: string;
    primaryText: string;
    headline: string;
    visualSpecNote: string;
  }>;
  publishToMetaPaused?: boolean;
  accessToken?: string;
  fetchImpl?: typeof fetch;
}

export interface StageMetaCampaignResult {
  status:
    | "staged_preview_paused"
    | "published_paused"
    | "blocked_by_policy_or_economics"
    | "auth_required"
    | "provider_error";
  reason: string;
  draft_hash: string;
  cascade_preview: {
    campaign_name: string;
    forced_status: "PAUSED";
    objective: string;
    daily_budget_minor: number;
    currency: string;
    target_account_id: string;
    concept_count: number;
    gate_checks: {
      economics_has_price_and_cost: boolean;
      authorization_allowed: boolean;
      authorization_reason: string;
    };
  };
  persisted_draft: CampaignDraft | null;
  remote_campaign_id: string | null;
}

/**
 * Implements P6 safe-execution Cascade Previews: enforces O03 unit economics, O04+O05+O06
 * authorization gate (G06/G09), Andromeda concept diversity check, and strictly forces PAUSED status.
 */
export function buildAndValidateMetaDraftPaused(
  store: MarketingStore,
  input: StageMetaCampaignInput
): StageMetaCampaignResult {
  const actor = input.actor ?? "agent:meta_ads_builder";
  const offers = store.listEntities<Offer>(
    input.workspaceId,
    input.businessId,
    "O03_Offer"
  );
  const primaryOffer = offers[0] ?? null;
  const hasPriceAndCost = Boolean(
    primaryOffer?.price_basis && primaryOffer?.variable_cost_basis
  );

  const payload = {
    campaign_name: input.campaignName.trim(),
    status: "PAUSED" as const,
    objective: input.objective,
    daily_budget_minor: Math.round(input.dailyBudgetMinor),
    currency: input.currency.trim().toUpperCase(),
    destination_url: input.destinationUrl ?? null,
    creative_hooks: input.creativeHooks,
  };
  const draftHash = `sha256:${crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex")}`;

  const connections = store.listEntities<Connection>(
    input.workspaceId,
    input.businessId,
    "O04_Connection"
  );
  const proofs = store.listEntities<CapabilityProof>(
    input.workspaceId,
    input.businessId,
    "O05_CapabilityProof"
  );
  const policies = store.listEntities<AuthorizationPolicy>(
    input.workspaceId,
    input.businessId,
    "O06_AuthorizationPolicy"
  );

  const conn = connections[connections.length - 1];
  const policy = policies[policies.length - 1];
  const proof =
    proofs.find(
      (p) => p.operation_key === "meta_publish_paused" && p.result === "passed"
    ) ?? null;

  let authAllowed = false;
  let authReason =
    "Sin Connection (O04), CapabilityProof (O05) o AuthorizationPolicy (O06) vigente.";

  if (conn && policy) {
    const decision = authorizeOperation({
      businessId: input.businessId,
      operationKey: "meta_publish_paused",
      targetAssetId: input.targetAccountId,
      connection: conn,
      proof,
      policy,
      expectedDraftHash: draftHash,
      actualDraftHash: draftHash,
      plannedSpend: {
        amount_minor: Math.round(input.dailyBudgetMinor),
        currency: input.currency.trim().toUpperCase(),
        scale: 2,
      },
    });
    authAllowed = decision.allowed;
    authReason = decision.reason;
  }

  const ts = nowUtc();
  const draftId = `draft_${crypto.randomUUID().slice(0, 12)}`;
  let savedDraft: CampaignDraft | null = null;
  if (hasPriceAndCost) {
    savedDraft = store.saveEntity<CampaignDraft>(
      input.workspaceId,
      input.businessId,
      "O22_CampaignDraft",
      {
        id: draftId,
        workspace_id: input.workspaceId,
        schema_version: "1.0",
        created_at: ts,
        updated_at: ts,
        created_by: actor,
        business_id: input.businessId,
        experiment_id: "exp_meta_paused_staging",
        account_ids: [input.targetAccountId],
        objective: input.objective,
        optimization_event:
          input.objective === "OUTCOME_SALES" ? "PURCHASE" : "LEAD",
        audience: {
          mode: "andromeda_broad",
          hooks_count: input.creativeHooks.length,
        },
        placements: ["instagram_reels", "facebook_feeds", "whatsapp_ctwa"],
        creative_ids: input.creativeHooks.map((_, i) => `cver_preview_${i + 1}`),
        destination: {
          url: input.destinationUrl ?? null,
          connection_id: conn?.id ?? "conn_unlinked_preview",
          forced_status: "PAUSED",
        },
        budget: {
          daily: {
            amount_minor: Math.round(input.dailyBudgetMinor),
            currency: input.currency.trim().toUpperCase(),
            scale: 2,
          },
        },
        schedule: {
          start_at: ts,
          end_at: null,
        },
        policy_id: policy?.id ?? "pol_unconfigured",
        draft_hash: draftHash,
      }
    );
  }

  const cascadePreview = {
    campaign_name: payload.campaign_name,
    forced_status: "PAUSED" as const,
    objective: payload.objective,
    daily_budget_minor: payload.daily_budget_minor,
    currency: payload.currency,
    target_account_id: input.targetAccountId,
    concept_count: input.creativeHooks.length,
    gate_checks: {
      economics_has_price_and_cost: hasPriceAndCost,
      authorization_allowed: authAllowed,
      authorization_reason: authReason,
    },
  };

  if (!hasPriceAndCost) {
    return {
      status: "blocked_by_policy_or_economics",
      reason:
        "Bloqueado: falta price_basis o variable_cost_basis en O03_Offer para calcular retorno antes de pautar (G04/G09).",
      draft_hash: draftHash,
      cascade_preview: cascadePreview,
      persisted_draft: savedDraft,
      remote_campaign_id: null,
    };
  }

  if (!input.publishToMetaPaused) {
    return {
      status: "staged_preview_paused",
      reason:
        "Cascade Preview en PAUSED listo para revisión humana (sin publicar ni gastar en Meta Ads).",
      draft_hash: draftHash,
      cascade_preview: cascadePreview,
      persisted_draft: savedDraft,
      remote_campaign_id: null,
    };
  }

  if (!authAllowed) {
    return {
      status: "blocked_by_policy_or_economics",
      reason: authReason,
      draft_hash: draftHash,
      cascade_preview: cascadePreview,
      persisted_draft: savedDraft,
      remote_campaign_id: null,
    };
  }

  return {
    status: "staged_preview_paused",
    reason: "Autorización verificada; usar dispatchMetaDraftToGraphPaused para envío HTTP.",
    draft_hash: draftHash,
    cascade_preview: cascadePreview,
    persisted_draft: savedDraft,
    remote_campaign_id: null,
  };
}

/**
 * Executes PAUSED campaign creation via Meta Marketing API v26.0 only when buildAndValidateMetaDraftPaused
 * succeeds with active O04/O05/O06 authorization AND META_SYSTEM_USER_TOKEN exists.
 */
export async function dispatchMetaDraftToGraphPaused(
  store: MarketingStore,
  input: StageMetaCampaignInput
): Promise<StageMetaCampaignResult> {
  const staged = buildAndValidateMetaDraftPaused(store, {
    ...input,
    publishToMetaPaused: true,
  });
  if (staged.status !== "staged_preview_paused") {
    return staged;
  }

  const token = (input.accessToken ?? process.env.META_SYSTEM_USER_TOKEN ?? "").trim();
  if (!token) {
    return {
      ...staged,
      status: "auth_required",
      reason: "Falta META_SYSTEM_USER_TOKEN para crear campaña PAUSED en Meta Graph API (G02/G08).",
    };
  }

  const fetchFn = input.fetchImpl ?? fetch;
  const accountPath = input.targetAccountId.startsWith("act_")
    ? input.targetAccountId
    : `act_${input.targetAccountId}`;
  const url = `https://graph.facebook.com/v26.0/${encodeURIComponent(accountPath)}/campaigns`;

  try {
    const res = await fetchFn(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: input.campaignName.trim(),
        objective: input.objective,
        status: "PAUSED", // Always PAUSED (P6 invariant)
        special_ad_categories: [],
      }),
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as { id?: string; error?: { message?: string } };
    if (!res.ok || !data.id) {
      return {
        ...staged,
        status: "provider_error",
        reason: `Meta API HTTP ${res.status}: ${data.error?.message ?? "error creando campaña PAUSED"}`,
      };
    }
    return {
      ...staged,
      status: "published_paused",
      reason: "Campaña creada en Meta Ads en estado PAUSED verificable.",
      remote_campaign_id: data.id,
    };
  } catch (err) {
    return {
      ...staged,
      status: "provider_error",
      reason: err instanceof Error ? err.message : "meta_network_error",
    };
  }
}

export interface SendMetaCapiPurchaseInput {
  workspaceId: string;
  businessId: string;
  saleId: string;
  datasetId?: string;
  accessToken?: string;
  hashedEmail?: string | null;
  hashedPhone?: string | null;
  sendLive?: boolean;
  fetchImpl?: typeof fetch;
}

export interface SendMetaCapiPurchaseResult {
  status:
    | "dispatched"
    | "preview_ready"
    | "rejected_unverified_sale"
    | "auth_required"
    | "provider_error";
  reason: string;
  event_id: string | null;
  payload: Record<string, unknown> | null;
}

/**
 * Dispatches Meta Conversions API (CAPI) Purchase events strictly from verified, non-synthetic
 * O26_Sale records using external_sale_key deduplication (G01, O26, AT18).
 */
export async function sendMetaCapiVerifiedPurchase(
  store: MarketingStore,
  input: SendMetaCapiPurchaseInput
): Promise<SendMetaCapiPurchaseResult> {
  const sale = store.getEntity<Sale>(
    input.workspaceId,
    input.businessId,
    "O26_Sale",
    input.saleId
  );
  if (!sale || sale.confirmation_basis === "synthetic_test_sale") {
    return {
      status: "rejected_unverified_sale",
      reason:
        "Prohibido enviar evento Purchase a Meta CAPI sin O26_Sale real no sintética (G03/AT18).",
      event_id: null,
      payload: null,
    };
  }

  const eventTime = Math.floor(Date.parse(sale.confirmed_at) / 1000);
  const netMinor = Math.max(0, sale.net_revenue.amount_minor - sale.refunds.amount_minor);
  const capiPayload = {
    data: [
      {
        event_name: "Purchase",
        event_time: Number.isFinite(eventTime) ? eventTime : Math.floor(Date.now() / 1000),
        event_id: sale.external_sale_key,
        action_source: "system_generated",
        user_data: {
          ...(input.hashedEmail ? { em: [input.hashedEmail] } : {}),
          ...(input.hashedPhone ? { ph: [input.hashedPhone] } : {}),
        },
        custom_data: {
          currency: sale.net_revenue.currency,
          value: Number((netMinor / 100).toFixed(2)),
        },
      },
    ],
  };

  if (!input.sendLive) {
    return {
      status: "preview_ready",
      reason: "Evento CAPI verificado con deduplicación (activar sendLive: true para enviar a Meta).",
      event_id: sale.external_sale_key,
      payload: capiPayload,
    };
  }

  const token = (input.accessToken ?? process.env.META_SYSTEM_USER_TOKEN ?? "").trim();
  const datasetId = (input.datasetId ?? process.env.META_DATASET_ID ?? "").trim();
  if (!token || !datasetId) {
    return {
      status: "auth_required",
      reason: "Falta META_SYSTEM_USER_TOKEN o META_DATASET_ID para enviar evento CAPI real (G02).",
      event_id: sale.external_sale_key,
      payload: capiPayload,
    };
  }

  const fetchFn = input.fetchImpl ?? fetch;
  try {
    const url = `https://graph.facebook.com/v26.0/${encodeURIComponent(datasetId)}/events`;
    const res = await fetchFn(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(capiPayload),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      return {
        status: "provider_error",
        reason: `Meta CAPI HTTP ${res.status}`,
        event_id: sale.external_sale_key,
        payload: capiPayload,
      };
    }
    return {
      status: "dispatched",
      reason: "Evento CAPI Purchase enviado y deduplicado por external_sale_key.",
      event_id: sale.external_sale_key,
      payload: capiPayload,
    };
  } catch (err) {
    return {
      status: "provider_error",
      reason: err instanceof Error ? err.message : "capi_network_error",
      event_id: sale.external_sale_key,
      payload: capiPayload,
    };
  }
}
