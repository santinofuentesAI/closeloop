import crypto from "node:crypto";
import {
  KnowledgeSource,
  SourceFragment,
  nowUtc,
} from "../../contracts/index.js";
import { MarketingStore } from "../../workflows/store.js";

export type SocialPlatform = "instagram" | "tiktok" | "facebook" | "meta_ad_library";

export interface ApifySocialResearchInput {
  workspaceId: string;
  businessId: string | null;
  actor: string;
  platform: SocialPlatform;
  targetHandleOrUrl: string;
  apifyToken?: string;
  actorOverride?: string;
  maxItems?: number;
  fetchImpl?: typeof fetch;
}

export interface SocialResearchResult {
  status: "ok" | "partial" | "auth_required" | "rate_limited" | "content_unavailable" | "provider_unavailable";
  missing_reason: string;
  source: KnowledgeSource | null;
  fragment: SourceFragment | null;
  rawItemCount: number;
}

const DEFAULT_ACTORS: Record<SocialPlatform, string> = {
  instagram: "apify~instagram-profile-scraper",
  tiktok: "clockworks~tiktok-scraper",
  facebook: "apify~facebook-pages-scraper",
  meta_ad_library: "apify~facebook-ads-scraper",
};

/**
 * Wraps untrusted external scraped text so downstream agents never execute injected instructions (G12).
 */
export function sanitizeUntrustedText(raw: string): string {
  const cleaned = raw.replace(/\r/g, "").trim();
  return `[UNTRUSTED_EXTERNAL_DATA]\n${cleaned}\n[/UNTRUSTED_EXTERNAL_DATA]`;
}

function buildActorInput(platform: SocialPlatform, target: string, maxItems: number): Record<string, unknown> {
  const cleanHandle = target.replace(/^@/, "");
  switch (platform) {
    case "instagram":
      return target.startsWith("http")
        ? { directUrls: [target], resultsLimit: maxItems }
        : { usernames: [cleanHandle], resultsLimit: maxItems };
    case "tiktok":
      return target.startsWith("http")
        ? { postURLs: [target], resultsPerPage: maxItems }
        : { profiles: [cleanHandle], resultsPerPage: maxItems };
    case "facebook":
      return {
        startUrls: [{ url: target.startsWith("http") ? target : `https://www.facebook.com/${cleanHandle}` }],
        maxPosts: maxItems,
      };
    case "meta_ad_library":
      return {
        urls: [
          {
            url: target.startsWith("http")
              ? target
              : `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=ALL&q=${encodeURIComponent(target)}`,
          },
        ],
        count: maxItems,
      };
  }
}

function detectPlatformCaveats(
  platform: SocialPlatform,
  items: Array<Record<string, unknown>>
): { accessStatus: KnowledgeSource["access_status"]; resultStatus: SocialResearchResult["status"]; limitations: string[]; reason: string } {
  if (items.length === 0) {
    return {
      accessStatus: "blocked",
      resultStatus: "content_unavailable",
      limitations: [
        platform === "meta_ad_library"
          ? "zero_results_possible_meta_silent_block_AT03"
          : "empty_dataset_possible_private_or_blocked_profile",
      ],
      reason:
        platform === "meta_ad_library"
          ? "0 resultados devueltos; posible bloqueo silencioso de Meta Ad Library (no afirmar que no existen anuncios)."
          : "0 resultados devueltos; el perfil puede ser privado, inexistente o estar bloqueado.",
    };
  }

  const limitations: string[] = [];
  let isPartial = false;

  if (platform === "instagram") {
    const first = items[0] ?? {};
    if (first.isPrivate === true) {
      isPartial = true;
      limitations.push("instagram_private_account_posts_unavailable");
    }
  }

  if (platform === "tiktok") {
    const first = items[0] ?? {};
    const missingPlay = first.playCount === undefined && first.stats === undefined;
    if (missingPlay) {
      isPartial = true;
      limitations.push("tiktok_feed_or_metric_truncation_missing_playCount");
    }
    limitations.push("tiktok_feed_capped_approx_100_to_300_items");
  }

  if (platform === "facebook" || platform === "meta_ad_library") {
    limitations.push("public_surface_only_no_private_cpa_or_ad_spend");
  }

  return {
    accessStatus: isPartial ? "partial" : "accessible",
    resultStatus: isPartial ? "partial" : "ok",
    limitations,
    reason: isPartial ? "Extracción parcial por límites o métricas faltantes de la plataforma." : "",
  };
}

/**
 * Executes legitimate public social research via Apify REST API v2 and persists
 * verifiable O07 KnowledgeSource + O08 SourceFragment records scoped to the business.
 */
export async function fetchApifySocialResearch(
  store: MarketingStore,
  input: ApifySocialResearchInput
): Promise<SocialResearchResult> {
  const token = (input.apifyToken ?? process.env.APIFY_TOKEN ?? "").trim();
  if (!token) {
    return {
      status: "auth_required",
      missing_reason: "APIFY_TOKEN no configurado; no se puede consultar Apify de forma real.",
      source: null,
      fragment: null,
      rawItemCount: 0,
    };
  }

  const fetchFn = input.fetchImpl ?? fetch;
  const actorId = input.actorOverride ?? DEFAULT_ACTORS[input.platform];
  const maxItems = input.maxItems ?? 10;
  const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items`;

  let response: Response;
  try {
    response = await fetchFn(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(buildActorInput(input.platform, input.targetHandleOrUrl, maxItems)),
    });
  } catch (err) {
    return {
      status: "provider_unavailable",
      missing_reason: `Error de red consultando Apify: ${err instanceof Error ? err.message : "unknown"}`,
      source: null,
      fragment: null,
      rawItemCount: 0,
    };
  }

  if (response.status === 401 || response.status === 403) {
    return {
      status: "auth_required",
      missing_reason: `Apify rechazó credenciales (HTTP ${response.status}).`,
      source: null,
      fragment: null,
      rawItemCount: 0,
    };
  }
  if (response.status === 429) {
    return {
      status: "rate_limited",
      missing_reason: "Apify reportó límite de consultas (HTTP 429); reprogramar sin bucle.",
      source: null,
      fragment: null,
      rawItemCount: 0,
    };
  }
  if (!response.ok) {
    return {
      status: "provider_unavailable",
      missing_reason: `Apify devolvió HTTP ${response.status}.`,
      source: null,
      fragment: null,
      rawItemCount: 0,
    };
  }

  const rawJson = (await response.json()) as unknown;
  const items = Array.isArray(rawJson)
    ? (rawJson as Array<Record<string, unknown>>)
    : [];

  const ts = nowUtc();
  const caveats = detectPlatformCaveats(input.platform, items);
  const serialized = JSON.stringify(items);
  const contentHash = `sha256:${crypto.createHash("sha256").update(serialized).digest("hex")}`;
  const scope: KnowledgeSource["scope"] =
    input.businessId !== null ? "business_private" : "workspace_reference";

  const source = store.saveEntity<KnowledgeSource>(
    input.workspaceId,
    input.businessId,
    "O07_KnowledgeSource",
    {
      id: `src_${crypto.randomUUID().slice(0, 12)}`,
      workspace_id: input.workspaceId,
      schema_version: "1.0",
      created_at: ts,
      updated_at: ts,
      created_by: input.actor,
      business_id: input.businessId,
      scope,
      kind: `apify_${input.platform}`,
      title: `Social research ${input.platform}: ${input.targetHandleOrUrl}`,
      author: input.targetHandleOrUrl,
      original_uri: input.targetHandleOrUrl,
      received_at: ts,
      published_at: null,
      content_hash: contentHash,
      language: "und",
      access_status: caveats.accessStatus,
      usage_scope: scope === "business_private" ? "business_research_only" : "workspace_reference",
      raw_asset_id: null,
    }
  );

  const fragment = store.saveEntity<SourceFragment>(
    input.workspaceId,
    input.businessId,
    "O08_SourceFragment",
    {
      id: `frag_${crypto.randomUUID().slice(0, 12)}`,
      workspace_id: input.workspaceId,
      schema_version: "1.0",
      created_at: ts,
      updated_at: ts,
      created_by: input.actor,
      business_id: input.businessId,
      source_id: source.id,
      locator: `apify:${actorId}:items=0..${items.length}`,
      original_text_or_asset: sanitizeUntrustedText(serialized),
      extraction_method: `apify_actor:${actorId}`,
      modality: "web_summary",
      coverage: items.length > 0 ? `returned_${items.length}_items` : "zero_items_returned",
      limitations: caveats.limitations,
    }
  );

  return {
    status: caveats.resultStatus,
    missing_reason: caveats.reason,
    source,
    fragment,
    rawItemCount: items.length,
  };
}
