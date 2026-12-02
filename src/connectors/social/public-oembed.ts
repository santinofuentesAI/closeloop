import crypto from "node:crypto";
import {
  KnowledgeSource,
  SourceFragment,
  nowUtc,
} from "../../contracts/index.js";
import { MarketingStore } from "../../workflows/store.js";
import { sanitizeUntrustedText } from "../apify/research.js";

export interface OembedMetadata {
  title: string;
  author_name: string;
  author_url?: string;
  thumbnail_url?: string;
  provider_name?: string;
}

export interface PublicOembedInput {
  workspaceId: string;
  businessId: string | null;
  actor: string;
  platform: "youtube" | "tiktok";
  videoUrl: string;
  fetchImpl?: typeof fetch;
}

export interface PublicOembedResult {
  status: "ok" | "content_unavailable" | "provider_unavailable";
  missing_reason: string;
  metadata: OembedMetadata | null;
  source: KnowledgeSource | null;
  fragment: SourceFragment | null;
}

/**
 * Queries official unauthenticated oEmbed endpoints for public YouTube/TikTok videos.
 * Strictly marks limitations so oEmbed metadata is never misrepresented as full video/metrics observation (KT01).
 */
export async function fetchPublicVideoOembed(
  store: MarketingStore,
  input: PublicOembedInput
): Promise<PublicOembedResult> {
  const fetchFn = input.fetchImpl ?? fetch;
  const endpoint =
    input.platform === "youtube"
      ? `https://www.youtube.com/oembed?url=${encodeURIComponent(input.videoUrl)}&format=json`
      : `https://www.tiktok.com/oembed?url=${encodeURIComponent(input.videoUrl)}`;

  let res: Response;
  try {
    res = await fetchFn(endpoint, { method: "GET" });
  } catch (err) {
    return {
      status: "provider_unavailable",
      missing_reason: `Error consultando oEmbed: ${err instanceof Error ? err.message : "unknown"}`,
      metadata: null,
      source: null,
      fragment: null,
    };
  }

  if (res.status === 404 || res.status === 401 || res.status === 403) {
    return {
      status: "content_unavailable",
      missing_reason: `Video público no disponible vía oEmbed (HTTP ${res.status}).`,
      metadata: null,
      source: null,
      fragment: null,
    };
  }
  if (!res.ok) {
    return {
      status: "provider_unavailable",
      missing_reason: `oEmbed devolvió HTTP ${res.status}.`,
      metadata: null,
      source: null,
      fragment: null,
    };
  }

  const data = (await res.json()) as Partial<OembedMetadata>;
  if (!data.title || !data.author_name) {
    return {
      status: "content_unavailable",
      missing_reason: "Respuesta oEmbed incompleta sin título ni autor.",
      metadata: null,
      source: null,
      fragment: null,
    };
  }

  const metadata: OembedMetadata = {
    title: data.title,
    author_name: data.author_name,
    author_url: data.author_url,
    thumbnail_url: data.thumbnail_url,
    provider_name: data.provider_name,
  };

  const ts = nowUtc();
  const rawPayload = JSON.stringify(metadata);
  const hash = `sha256:${crypto.createHash("sha256").update(rawPayload).digest("hex")}`;
  const scope: KnowledgeSource["scope"] =
    input.businessId !== null ? "business_private" : "public_reference";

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
      kind: `${input.platform}_oembed`,
      title: metadata.title,
      author: metadata.author_name,
      original_uri: input.videoUrl,
      received_at: ts,
      published_at: null,
      content_hash: hash,
      language: "und",
      access_status: "partial",
      usage_scope: scope === "business_private" ? "business_research_only" : "public_reference",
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
      locator: `oembed:${input.platform}`,
      original_text_or_asset: sanitizeUntrustedText(rawPayload),
      extraction_method: "official_oembed_json",
      modality: "web_summary",
      coverage: "metadata_only",
      limitations: [
        "oembed_metadata_only_no_views_likes_transcript_or_video_frames",
      ],
    }
  );

  return {
    status: "ok",
    missing_reason: "",
    metadata,
    source,
    fragment,
  };
}
