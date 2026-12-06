import { createHash } from "node:crypto";
import { sanitizeUntrustedText } from "../connectors/apify/research.js";
import { KnowledgeSource, SourceFragment, nowUtc } from "../contracts/index.js";
import { parsePublicHttpUrl } from "../utils/url-safety.js";
import { MarketingStore } from "../workflows/store.js";

export type TalentJobBoardSource =
  | "remotive"
  | "arbeitnow"
  | "greenhouse"
  | "lever"
  | "linkedin_jobs"
  | "linkedin_profiles"
  | "indeed"
  | "computrabajo";

export interface SearchPublicJobBoardsInput {
  workspaceId: string;
  businessId: string | null;
  actor: string;
  query: string;
  countryCode?: string | null;
  location?: string | null;
  sources?: TalentJobBoardSource[];
  companyBoardSlugs?: {
    greenhouse?: string[];
    lever?: string[];
  };
  limitPerSource?: number;
  excludeKeywords?: string[];
  apifyToken?: string;
  apifyLinkedinActorId?: string;
  fetchImpl?: typeof fetch;
}

export interface HiringMarketInsights {
  unique_postings_count: number;
  duplicate_postings_removed: number;
  top_mentioned_skills: Array<{ skill: string; count: number }>;
  verbatim_salary_mentions: string[];
  missing_salary_reason: string | null;
  remote_postings_count: number;
}

export interface TalentPostingItem {
  id: string;
  source: TalentJobBoardSource;
  title: string;
  company_or_name: string;
  location: string | null;
  url: string;
  published_at: string | null;
  summary_sanitized: string;
  missing_reason: string | null;
}

export interface BoardSearchDiagnostic {
  source: TalentJobBoardSource;
  status: "ok" | "auth_required" | "skipped" | "error";
  fetched_count: number;
  missing_reason: string | null;
}

export interface SearchJobBoardsResult {
  status: "ok" | "partial" | "auth_required";
  query: string;
  country_code: string | null;
  diagnostics: BoardSearchDiagnostic[];
  items: TalentPostingItem[];
  hiring_market_insights: HiringMarketInsights;
  knowledge_source_ids: string[];
  deduplicated_sources: number;
  unverified_external_warning: string;
}

export interface RoleRequirements {
  role_title: string;
  must_have_skills: string[];
  nice_to_have_skills?: string[];
  min_years_experience?: number | null;
  target_country?: string | null;
  target_languages?: string[];
  work_sample_task?: string | null;
}

export interface CandidateProfileInput {
  candidate_id: string;
  full_name: string;
  headline?: string | null;
  source: TalentJobBoardSource | "manual_referral";
  profile_url?: string | null;
  location?: string | null;
  years_experience?: number | null;
  skills?: string[];
  languages?: string[];
  evidence_links?: string[];
  raw_bio_or_cv_text?: string | null;
}

export interface CandidateScoreReport {
  candidate_id: string;
  full_name: string;
  source: CandidateProfileInput["source"];
  profile_url: string | null;
  fit_score_0_to_100: number;
  tier: "A_strong_match" | "B_potential_validate" | "C_gap_or_missing_evidence";
  matched_must_have_skills: string[];
  missing_must_have_skills: string[];
  matched_nice_to_have_skills: string[];
  years_experience: number | null;
  missing_reasons: string[];
  verification_checklist: {
    has_declared_years_experience: boolean;
    has_verifiable_evidence_links: boolean;
    zero_missing_must_have_skills: boolean;
    ready_for_paid_work_sample: boolean;
  };
  sanitized_summary: string;
  structured_interview_questions: string[];
  work_sample_prompt: string;
}

export interface CandidateRankingResult {
  status: "ok" | "invalid_input";
  role_title: string;
  evaluated_count: number;
  methodology: string;
  comparison_summary: {
    tier_a_candidate_ids: string[];
    top_candidate_id: string | null;
    runner_up_differential_skills: string[];
    hiring_readiness_note: string;
  };
  ranked_candidates: CandidateScoreReport[];
  missing_reason?: string;
}

const DEFAULT_SOURCES: TalentJobBoardSource[] = [
  "remotive",
  "arbeitnow",
  "linkedin_jobs",
  "linkedin_profiles",
];

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function sha256(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase();
}

function validateSafeUrlOrNull(raw: string | undefined | null): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    return parsePublicHttpUrl(raw.trim()).toString();
  } catch {
    return null;
  }
}

function persistSourceAndFragments(
  store: MarketingStore | null,
  params: {
    workspaceId: string;
    businessId: string | null;
    actor: string;
    kind: string;
    language: string;
    sourceUrl: string;
    authorHandle: string;
    items: TalentPostingItem[];
  },
): { sourceId: string | null; deduplicated: boolean } {
  if (!store || params.items.length === 0) {
    return { sourceId: null, deduplicated: false };
  }

  const rawPayload = JSON.stringify(
    params.items.map((item) => ({
      title: item.title,
      company: item.company_or_name,
      url: item.url,
      published_at: item.published_at,
    })),
  );
  const contentHash = `sha256:${sha256(rawPayload)}`;
  const existing = store.findKnowledgeSourceByHash(
    params.workspaceId,
    params.businessId,
    contentHash,
  );
  if (existing && typeof existing["id"] === "string") {
    return { sourceId: existing["id"], deduplicated: true };
  }

  const timestamp = nowUtc();
  const sourceId = `ks_talent_${sha256(`${params.sourceUrl}:${timestamp}`).slice(0, 14)}`;
  const scope: KnowledgeSource["scope"] =
    params.businessId !== null ? "business_private" : "public_reference";

  const ks: KnowledgeSource = {
    id: sourceId,
    workspace_id: params.workspaceId,
    schema_version: "1.0",
    created_at: timestamp,
    updated_at: timestamp,
    created_by: params.actor,
    business_id: params.businessId,
    scope,
    kind: params.kind,
    title: sanitizeUntrustedText(`Talent Search: ${params.authorHandle}`),
    author: params.authorHandle,
    original_uri: params.sourceUrl,
    received_at: timestamp,
    published_at: null,
    content_hash: contentHash,
    language: params.language,
    access_status: "accessible",
    usage_scope: scope === "business_private" ? "business_research_only" : "public_reference",
    raw_asset_id: null,
  };

  store.saveEntity(params.workspaceId, params.businessId, "O07_KnowledgeSource", ks);

  for (const item of params.items.slice(0, 20)) {
    const fragment: SourceFragment = {
      id: `frag_${sha256(`${sourceId}:${item.id}`).slice(0, 14)}`,
      workspace_id: params.workspaceId,
      schema_version: "1.0",
      created_at: timestamp,
      updated_at: timestamp,
      created_by: params.actor,
      business_id: params.businessId,
      source_id: sourceId,
      locator: `${item.source}:${item.id}`,
      original_text_or_asset: sanitizeUntrustedText(
        `${item.title} (${item.company_or_name}) — ${item.url}`,
      ),
      extraction_method: "public_job_board_api",
      modality: "web_summary",
      coverage: "listing_metadata_only",
      limitations: ["unverified_external_posting_G12"],
    };
    store.saveEntity(params.workspaceId, params.businessId, "O08_SourceFragment", fragment);
  }

  return { sourceId, deduplicated: false };
}

async function fetchRemotive(
  query: string,
  limit: number,
  fetchImpl: typeof fetch,
): Promise<{ items: TalentPostingItem[]; sourceUrl: string }> {
  const url = parsePublicHttpUrl(
    `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(query)}&limit=${limit}`,
  );
  const res = await fetchImpl(url.toString(), {
    method: "GET",
    headers: { Accept: "application/json", "User-Agent": "CloseLoop/1.0" },
  });
  if (!res.ok) {
    throw new Error(`Remotive HTTP ${res.status}`);
  }
  const data = (await res.json()) as { jobs?: Array<Record<string, unknown>> };
  const jobs = Array.isArray(data.jobs) ? data.jobs.slice(0, limit) : [];

  const items: TalentPostingItem[] = [];
  for (const job of jobs) {
    const safeUrl = validateSafeUrlOrNull(
      typeof job["url"] === "string" ? job["url"] : null,
    );
    if (!safeUrl) continue;
    const rawDesc =
      typeof job["description"] === "string" ? stripHtml(job["description"]) : "";
    items.push({
      id: `remotive_${String(job["id"] ?? sha256(safeUrl).slice(0, 10))}`,
      source: "remotive",
      title: String(job["title"] ?? "Untitled role").trim(),
      company_or_name: String(job["company_name"] ?? "Unknown company").trim(),
      location:
        typeof job["candidate_required_location"] === "string" &&
        job["candidate_required_location"].trim()
          ? job["candidate_required_location"].trim()
          : null,
      url: safeUrl,
      published_at:
        typeof job["publication_date"] === "string" ? job["publication_date"] : null,
      summary_sanitized: sanitizeUntrustedText(rawDesc.slice(0, 600)),
      missing_reason: rawDesc ? null : "description_missing_in_feed",
    });
  }
  return { items, sourceUrl: url.toString() };
}

async function fetchArbeitnow(
  query: string,
  limit: number,
  fetchImpl: typeof fetch,
): Promise<{ items: TalentPostingItem[]; sourceUrl: string }> {
  const url = parsePublicHttpUrl("https://www.arbeitnow.com/api/job-board-api?page=1");
  const res = await fetchImpl(url.toString(), {
    method: "GET",
    headers: { Accept: "application/json", "User-Agent": "CloseLoop/1.0" },
  });
  if (!res.ok) {
    throw new Error(`Arbeitnow HTTP ${res.status}`);
  }
  const data = (await res.json()) as { data?: Array<Record<string, unknown>> };
  const rows = Array.isArray(data.data) ? data.data : [];
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const matched = rows.filter((row) => {
    if (terms.length === 0) return true;
    const haystack = `${String(row["title"] ?? "")} ${String(row["company_name"] ?? "")} ${stripHtml(String(row["description"] ?? ""))}`.toLowerCase();
    return terms.some((t) => haystack.includes(t));
  });

  const items: TalentPostingItem[] = [];
  for (const row of matched.slice(0, limit)) {
    const safeUrl = validateSafeUrlOrNull(
      typeof row["url"] === "string" ? row["url"] : null,
    );
    if (!safeUrl) continue;
    const rawDesc =
      typeof row["description"] === "string" ? stripHtml(row["description"]) : "";
    items.push({
      id: `arbeitnow_${String(row["slug"] ?? sha256(safeUrl).slice(0, 10))}`,
      source: "arbeitnow",
      title: String(row["title"] ?? "Untitled role").trim(),
      company_or_name: String(row["company_name"] ?? "Unknown company").trim(),
      location:
        typeof row["location"] === "string" && row["location"].trim()
          ? row["location"].trim()
          : null,
      url: safeUrl,
      published_at:
        typeof row["created_at"] === "number"
          ? new Date(row["created_at"] * 1000).toISOString()
          : typeof row["created_at"] === "string"
            ? row["created_at"]
            : null,
      summary_sanitized: sanitizeUntrustedText(rawDesc.slice(0, 600)),
      missing_reason: rawDesc ? null : "description_missing_in_feed",
    });
  }
  return { items, sourceUrl: url.toString() };
}

async function fetchGreenhouse(
  slugs: string[],
  query: string,
  limit: number,
  fetchImpl: typeof fetch,
): Promise<{ items: TalentPostingItem[]; sourceUrls: string[] }> {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const items: TalentPostingItem[] = [];
  const sourceUrls: string[] = [];

  for (const rawSlug of slugs) {
    const slug = rawSlug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (!slug) continue;
    const url = parsePublicHttpUrl(
      `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`,
    );
    sourceUrls.push(url.toString());
    const res = await fetchImpl(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json", "User-Agent": "CloseLoop/1.0" },
    });
    if (!res.ok) {
      throw new Error(`Greenhouse (${slug}) HTTP ${res.status}`);
    }
    const data = (await res.json()) as { jobs?: Array<Record<string, unknown>> };
    const jobs = Array.isArray(data.jobs) ? data.jobs : [];
    for (const job of jobs) {
      const title = String(job["title"] ?? "Untitled role").trim();
      const content =
        typeof job["content"] === "string" ? stripHtml(job["content"]) : "";
      const haystack = `${title} ${content}`.toLowerCase();
      if (terms.length > 0 && !terms.some((t) => haystack.includes(t))) {
        continue;
      }
      const safeUrl = validateSafeUrlOrNull(
        typeof job["absolute_url"] === "string" ? job["absolute_url"] : null,
      );
      if (!safeUrl) continue;
      const locObj = job["location"] as Record<string, unknown> | undefined;
      items.push({
        id: `greenhouse_${slug}_${String(job["id"] ?? sha256(safeUrl).slice(0, 10))}`,
        source: "greenhouse",
        title,
        company_or_name: slug,
        location:
          locObj && typeof locObj["name"] === "string" && locObj["name"].trim()
            ? locObj["name"].trim()
            : null,
        url: safeUrl,
        published_at:
          typeof job["updated_at"] === "string" ? job["updated_at"] : null,
        summary_sanitized: sanitizeUntrustedText(content.slice(0, 600)),
        missing_reason: content ? null : "content_missing_in_feed",
      });
      if (items.length >= limit) break;
    }
    if (items.length >= limit) break;
  }

  return { items, sourceUrls };
}

async function fetchLever(
  slugs: string[],
  query: string,
  limit: number,
  fetchImpl: typeof fetch,
): Promise<{ items: TalentPostingItem[]; sourceUrls: string[] }> {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const items: TalentPostingItem[] = [];
  const sourceUrls: string[] = [];

  for (const rawSlug of slugs) {
    const slug = rawSlug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    if (!slug) continue;
    const url = parsePublicHttpUrl(
      `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`,
    );
    sourceUrls.push(url.toString());
    const res = await fetchImpl(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json", "User-Agent": "CloseLoop/1.0" },
    });
    if (!res.ok) {
      throw new Error(`Lever (${slug}) HTTP ${res.status}`);
    }
    const jobs = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(jobs)) continue;

    for (const job of jobs) {
      const title = String(job["text"] ?? "Untitled role").trim();
      const desc =
        typeof job["descriptionPlain"] === "string"
          ? job["descriptionPlain"]
          : typeof job["description"] === "string"
            ? stripHtml(job["description"])
            : "";
      const haystack = `${title} ${desc}`.toLowerCase();
      if (terms.length > 0 && !terms.some((t) => haystack.includes(t))) {
        continue;
      }
      const safeUrl = validateSafeUrlOrNull(
        typeof job["hostedUrl"] === "string" ? job["hostedUrl"] : null,
      );
      if (!safeUrl) continue;
      const cats = job["categories"] as Record<string, unknown> | undefined;
      items.push({
        id: `lever_${slug}_${String(job["id"] ?? sha256(safeUrl).slice(0, 10))}`,
        source: "lever",
        title,
        company_or_name: slug,
        location:
          cats && typeof cats["location"] === "string" && cats["location"].trim()
            ? cats["location"].trim()
            : null,
        url: safeUrl,
        published_at:
          typeof job["createdAt"] === "number"
            ? new Date(job["createdAt"]).toISOString()
            : null,
        summary_sanitized: sanitizeUntrustedText(desc.slice(0, 600)),
        missing_reason: desc ? null : "description_missing_in_feed",
      });
      if (items.length >= limit) break;
    }
    if (items.length >= limit) break;
  }

  return { items, sourceUrls };
}

async function fetchApifyBoard(
  source: "linkedin_jobs" | "linkedin_profiles" | "indeed" | "computrabajo",
  params: {
    token: string;
    actorId: string;
    query: string;
    location: string | null;
    limit: number;
    fetchImpl: typeof fetch;
  },
): Promise<{ items: TalentPostingItem[]; sourceUrl: string }> {
  const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(params.actorId)}/run-sync-get-dataset-items?token=${encodeURIComponent(params.token)}`;
  const res = await params.fetchImpl(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      query: params.query,
      location: params.location ?? undefined,
      maxItems: params.limit,
    }),
  });
  if (!res.ok) {
    throw new Error(`Apify ${source} HTTP ${res.status}`);
  }
  const rows = (await res.json()) as Array<Record<string, unknown>>;
  if (!Array.isArray(rows)) return { items: [], sourceUrl: "https://api.apify.com" };

  const items: TalentPostingItem[] = [];
  for (const row of rows.slice(0, params.limit)) {
    const safeUrl = validateSafeUrlOrNull(
      typeof row["url"] === "string"
        ? row["url"]
        : typeof row["profileUrl"] === "string"
          ? row["profileUrl"]
          : typeof row["jobUrl"] === "string"
            ? row["jobUrl"]
            : null,
    );
    if (!safeUrl) continue;
    const title = String(
      row["title"] ?? row["headline"] ?? row["positionName"] ?? "Profile/Listing",
    ).trim();
    const companyOrName = String(
      row["fullName"] ?? row["name"] ?? row["companyName"] ?? row["company"] ?? "Unknown",
    ).trim();
    const rawDesc = String(row["summary"] ?? row["description"] ?? row["about"] ?? "").trim();
    items.push({
      id: `${source}_${sha256(safeUrl).slice(0, 12)}`,
      source,
      title,
      company_or_name: companyOrName,
      location:
        typeof row["location"] === "string" && row["location"].trim()
          ? row["location"].trim()
          : null,
      url: safeUrl,
      published_at:
        typeof row["publishedAt"] === "string"
          ? row["publishedAt"]
          : typeof row["postedAt"] === "string"
            ? row["postedAt"]
            : null,
      summary_sanitized: sanitizeUntrustedText(rawDesc.slice(0, 600)),
      missing_reason: rawDesc ? null : "summary_missing_in_apify_item",
    });
  }

  return { items, sourceUrl: `https://api.apify.com/v2/acts/${params.actorId}` };
}

/**
 * Searches public job boards and authorized LinkedIn/board connectors while respecting epistemic honesty
 * (`auth_required` when gated connectors lack `APIFY_TOKEN`) and neutralizing all external copy (`G12`).
 */
export async function searchPublicJobBoards(
  store: MarketingStore | null,
  input: SearchPublicJobBoardsInput,
): Promise<SearchJobBoardsResult> {
  const sources = input.sources && input.sources.length > 0 ? input.sources : DEFAULT_SOURCES;
  const limit = Math.max(1, Math.min(input.limitPerSource ?? 10, 50));
  const fetchImpl = input.fetchImpl ?? fetch;
  const apifyToken = input.apifyToken ?? process.env["APIFY_TOKEN"];

  const diagnostics: BoardSearchDiagnostic[] = [];
  const items: TalentPostingItem[] = [];
  const knowledgeSourceIds: string[] = [];
  let deduplicatedSources = 0;

  for (const source of sources) {
    try {
      if (source === "remotive") {
        const res = await fetchRemotive(input.query, limit, fetchImpl);
        items.push(...res.items);
        diagnostics.push({
          source,
          status: "ok",
          fetched_count: res.items.length,
          missing_reason: null,
        });
        const persisted = persistSourceAndFragments(store, {
          workspaceId: input.workspaceId,
          businessId: input.businessId,
          actor: input.actor,
          kind: "job_board:remotive",
          language: "en",
          sourceUrl: res.sourceUrl,
          authorHandle: "remotive_public_api",
          items: res.items,
        });
        if (persisted.sourceId) knowledgeSourceIds.push(persisted.sourceId);
        if (persisted.deduplicated) deduplicatedSources += 1;
        continue;
      }

      if (source === "arbeitnow") {
        const res = await fetchArbeitnow(input.query, limit, fetchImpl);
        items.push(...res.items);
        diagnostics.push({
          source,
          status: "ok",
          fetched_count: res.items.length,
          missing_reason: null,
        });
        const persisted = persistSourceAndFragments(store, {
          workspaceId: input.workspaceId,
          businessId: input.businessId,
          actor: input.actor,
          kind: "job_board:arbeitnow",
          language: "en",
          sourceUrl: res.sourceUrl,
          authorHandle: "arbeitnow_public_api",
          items: res.items,
        });
        if (persisted.sourceId) knowledgeSourceIds.push(persisted.sourceId);
        if (persisted.deduplicated) deduplicatedSources += 1;
        continue;
      }

      if (source === "greenhouse") {
        const slugs = input.companyBoardSlugs?.greenhouse ?? [];
        if (slugs.length === 0) {
          diagnostics.push({
            source,
            status: "skipped",
            fetched_count: 0,
            missing_reason: "companyBoardSlugs.greenhouse no proporcionado.",
          });
          continue;
        }
        const res = await fetchGreenhouse(slugs, input.query, limit, fetchImpl);
        items.push(...res.items);
        diagnostics.push({
          source,
          status: "ok",
          fetched_count: res.items.length,
          missing_reason: null,
        });
        const persisted = persistSourceAndFragments(store, {
          workspaceId: input.workspaceId,
          businessId: input.businessId,
          actor: input.actor,
          kind: "job_board:greenhouse",
          language: "en",
          sourceUrl: res.sourceUrls[0] ?? "https://boards-api.greenhouse.io",
          authorHandle: `greenhouse:${slugs.join(",")}`,
          items: res.items,
        });
        if (persisted.sourceId) knowledgeSourceIds.push(persisted.sourceId);
        if (persisted.deduplicated) deduplicatedSources += 1;
        continue;
      }

      if (source === "lever") {
        const slugs = input.companyBoardSlugs?.lever ?? [];
        if (slugs.length === 0) {
          diagnostics.push({
            source,
            status: "skipped",
            fetched_count: 0,
            missing_reason: "companyBoardSlugs.lever no proporcionado.",
          });
          continue;
        }
        const res = await fetchLever(slugs, input.query, limit, fetchImpl);
        items.push(...res.items);
        diagnostics.push({
          source,
          status: "ok",
          fetched_count: res.items.length,
          missing_reason: null,
        });
        const persisted = persistSourceAndFragments(store, {
          workspaceId: input.workspaceId,
          businessId: input.businessId,
          actor: input.actor,
          kind: "job_board:lever",
          language: "en",
          sourceUrl: res.sourceUrls[0] ?? "https://api.lever.co",
          authorHandle: `lever:${slugs.join(",")}`,
          items: res.items,
        });
        if (persisted.sourceId) knowledgeSourceIds.push(persisted.sourceId);
        if (persisted.deduplicated) deduplicatedSources += 1;
        continue;
      }

      // Gated / commercial boards (LinkedIn, Indeed, Computrabajo) require an authorized connector such as Apify.
      if (!apifyToken || !apifyToken.trim()) {
        diagnostics.push({
          source,
          status: "auth_required",
          fetched_count: 0,
          missing_reason:
            `No se puede consultar ${source} sin APIFY_TOKEN configurado o exportación CSV/PDF proporcionada por el usuario (G03/G08: sin bypass de login/anti-bot).`,
        });
        continue;
      }

      const defaultActorMap: Record<
        "linkedin_jobs" | "linkedin_profiles" | "indeed" | "computrabajo",
        string
      > = {
        linkedin_jobs: "curious_coder~linkedin-jobs-scraper",
        linkedin_profiles: "harvestapi~linkedin-profile-search",
        indeed: "misceres~indeed-scraper",
        computrabajo: "apify~web-scraper",
      };
      const actorId = input.apifyLinkedinActorId ?? defaultActorMap[source];
      const res = await fetchApifyBoard(source, {
        token: apifyToken.trim(),
        actorId,
        query: input.query,
        location: input.location ?? input.countryCode ?? null,
        limit,
        fetchImpl,
      });
      items.push(...res.items);
      diagnostics.push({
        source,
        status: "ok",
        fetched_count: res.items.length,
        missing_reason: null,
      });
      const persisted = persistSourceAndFragments(store, {
        workspaceId: input.workspaceId,
        businessId: input.businessId,
        actor: input.actor,
        kind: `job_board:${source}`,
        language: "es",
        sourceUrl: res.sourceUrl,
        authorHandle: actorId,
        items: res.items,
      });
      if (persisted.sourceId) knowledgeSourceIds.push(persisted.sourceId);
      if (persisted.deduplicated) deduplicatedSources += 1;
    } catch (error) {
      diagnostics.push({
        source,
        status: "error",
        fetched_count: 0,
        missing_reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const excludeTerms = (input.excludeKeywords ?? [])
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  const dedupedItems: TalentPostingItem[] = [];
  const seenKeys = new Set<string>();
  let duplicatePostingsRemoved = 0;

  for (const item of items) {
    const textForFilter = `${item.title} ${item.company_or_name} ${item.summary_sanitized}`.toLowerCase();
    if (excludeTerms.some((term) => textForFilter.includes(term))) {
      continue;
    }
    const dedupKey = `${item.title.trim().toLowerCase()}::${item.company_or_name.trim().toLowerCase()}`;
    if (seenKeys.has(dedupKey)) {
      duplicatePostingsRemoved += 1;
      continue;
    }
    seenKeys.add(dedupKey);
    dedupedItems.push(item);
  }

  const trackedSkillPatterns: Array<{ skill: string; pattern: RegExp }> = [
    { skill: "crm / hubspot / salesforce", pattern: /\b(crm|hubspot|salesforce|pipedrive)\b/i },
    { skill: "meta ads / performance", pattern: /\b(meta ads|facebook ads|google ads|performance|cac|roas)\b/i },
    { skill: "whatsapp / closing", pattern: /\b(whatsapp|closer|closing|b2b|ventas|sales)\b/i },
    { skill: "seo / content / copywriting", pattern: /\b(seo|geo|copywriting|content|contenido)\b/i },
    { skill: "analytics / sql / excel", pattern: /\b(analytics|ga4|sql|excel|data)\b/i },
    { skill: "typescript / react / python", pattern: /\b(typescript|react|node|python|api)\b/i },
  ];

  const topMentionedSkills = trackedSkillPatterns
    .map((entry) => ({
      skill: entry.skill,
      count: dedupedItems.filter((it) =>
        entry.pattern.test(`${it.title} ${it.summary_sanitized}`),
      ).length,
    }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);

  const verbatimSalaryMentions: string[] = [];
  const salaryRe = /(?:USD|\$|EUR|€)\s?\d[\d.,kK+]*(?:\s?(?:-|–|to|a)\s?(?:USD|\$|EUR|€)?\s?\d[\d.,kK+]*)?/g;
  for (const it of dedupedItems) {
    const matches = it.summary_sanitized.match(salaryRe);
    if (matches) {
      for (const m of matches) {
        if (!verbatimSalaryMentions.includes(m)) verbatimSalaryMentions.push(m);
      }
    }
  }

  const remotePostingsCount = dedupedItems.filter((it) =>
    /\b(remote|remoto|latam|anywhere|worldwide)\b/i.test(
      `${it.location ?? ""} ${it.title}`,
    ),
  ).length;

  const anyOk = diagnostics.some((d) => d.status === "ok");
  const allAuthRequired =
    diagnostics.length > 0 && diagnostics.every((d) => d.status === "auth_required");

  const status: SearchJobBoardsResult["status"] = allAuthRequired
    ? "auth_required"
    : anyOk && diagnostics.every((d) => d.status === "ok" || d.status === "skipped")
      ? "ok"
      : "partial";

  return {
    status,
    query: input.query,
    country_code: input.countryCode ?? null,
    diagnostics,
    items: dedupedItems,
    hiring_market_insights: {
      unique_postings_count: dedupedItems.length,
      duplicate_postings_removed: duplicatePostingsRemoved,
      top_mentioned_skills: topMentionedSkills,
      verbatim_salary_mentions: verbatimSalaryMentions.slice(0, 10),
      missing_salary_reason:
        verbatimSalaryMentions.length === 0
          ? "No se declararon montos salariales explícitos en los feeds públicos consultados (G04: no se estiman sueldos)."
          : null,
      remote_postings_count: remotePostingsCount,
    },
    knowledge_source_ids: knowledgeSourceIds,
    deduplicated_sources: deduplicatedSources,
    unverified_external_warning:
      "Todas las ofertas y perfiles recuperados provienen de fuentes externas no verificadas (trust_tier: external_unverified) y fueron sanitizados con [UNTRUSTED_EXTERNAL_DATA].",
  };
}

/**
 * Evaluates and ranks candidate profiles against role requirements using a transparent 0-100 rubric:
 * 50 pts must-have skills, 15 pts nice-to-have skills, 15 pts experience (with null penalty protection
 * & explicit missing_reason), 10 pts verifiable evidence links, 10 pts country/language fit.
 * Also persists an evaluation KnowledgeSource note if `store` & `businessId` are provided.
 */
export function evaluateAndRankCandidates(
  store: MarketingStore | null,
  params: {
    workspaceId: string;
    businessId: string | null;
    actor: string;
    role: RoleRequirements;
    candidates: CandidateProfileInput[];
  },
): CandidateRankingResult {
  const { role, candidates } = params;
  if (!role.role_title.trim() || role.must_have_skills.length === 0) {
    return {
      status: "invalid_input",
      role_title: role.role_title,
      evaluated_count: 0,
      methodology: "MC-107 Structured Hiring Rubric (0-100)",
      comparison_summary: {
        tier_a_candidate_ids: [],
        top_candidate_id: null,
        runner_up_differential_skills: [],
        hiring_readiness_note: "Entrada inválida: falta role_title o must_have_skills.",
      },
      ranked_candidates: [],
      missing_reason: "Se requiere role_title y al menos un skill en must_have_skills.",
    };
  }

  const normalizedMustHave = role.must_have_skills.map(normalizeToken).filter(Boolean);
  const normalizedNice = (role.nice_to_have_skills ?? []).map(normalizeToken).filter(Boolean);
  const targetLanguages = (role.target_languages ?? []).map(normalizeToken).filter(Boolean);
  const targetCountry = role.target_country ? normalizeToken(role.target_country) : null;

  const reports: CandidateScoreReport[] = candidates.map((cand) => {
    const missingReasons: string[] = [];
    const candSkills = (cand.skills ?? []).map(normalizeToken);
    const bioText = normalizeToken(
      `${cand.headline ?? ""} ${cand.raw_bio_or_cv_text ?? ""}`,
    );

    const matchedMust: string[] = [];
    const missingMust: string[] = [];
    for (const skill of normalizedMustHave) {
      if (candSkills.some((s) => s.includes(skill) || skill.includes(s)) || bioText.includes(skill)) {
        matchedMust.push(skill);
      } else {
        missingMust.push(skill);
      }
    }

    const matchedNice: string[] = [];
    for (const skill of normalizedNice) {
      if (candSkills.some((s) => s.includes(skill) || skill.includes(s)) || bioText.includes(skill)) {
        matchedNice.push(skill);
      }
    }

    // 1. Must-have skills (0-50)
    const mustScore = (matchedMust.length / normalizedMustHave.length) * 50;

    // 2. Nice-to-have skills (0-15)
    const niceScore =
      normalizedNice.length > 0 ? (matchedNice.length / normalizedNice.length) * 15 : 15;

    // 3. Years experience (0-15) — never fabricated if missing (G04)
    let expScore = 0;
    const minExp = role.min_years_experience ?? null;
    if (cand.years_experience === null || cand.years_experience === undefined) {
      missingReasons.push("years_experience no verificable en el perfil proporcionado.");
      expScore = 0;
    } else if (minExp === null || minExp <= 0) {
      expScore = 15;
    } else {
      expScore = Math.min(1, cand.years_experience / minExp) * 15;
    }

    // 4. Verifiable public evidence links (0-10)
    const validEvidence = (cand.evidence_links ?? []).filter(
      (link) => validateSafeUrlOrNull(link) !== null,
    );
    const evidenceScore = validEvidence.length > 0 ? Math.min(10, validEvidence.length * 5) : 0;
    if (validEvidence.length === 0) {
      missingReasons.push("Sin links de portafolio/evidencia pública adjuntos.");
    }

    // 5. Location & language alignment (0-10)
    let localeScore = 0;
    const candLocation = cand.location ? normalizeToken(cand.location) : "";
    const candLangs = (cand.languages ?? []).map(normalizeToken);
    if (!targetCountry && targetLanguages.length === 0) {
      localeScore = 10;
    } else {
      let parts = 0;
      let earned = 0;
      if (targetCountry) {
        parts += 1;
        if (candLocation.includes(targetCountry) || candLocation.includes("remoto") || candLocation.includes("remote")) {
          earned += 1;
        }
      }
      if (targetLanguages.length > 0) {
        parts += 1;
        const langHits = targetLanguages.filter((l) => candLangs.includes(l) || bioText.includes(l));
        earned += langHits.length / targetLanguages.length;
      }
      localeScore = parts > 0 ? (earned / parts) * 10 : 10;
    }

    const total = Math.round(mustScore + niceScore + expScore + evidenceScore + localeScore);
    const tier: CandidateScoreReport["tier"] =
      total >= 75 && missingMust.length === 0
        ? "A_strong_match"
        : total >= 50
          ? "B_potential_validate"
          : "C_gap_or_missing_evidence";

    const safeProfileUrl = validateSafeUrlOrNull(cand.profile_url ?? null);
    const rawPreview = `${cand.headline ?? ""} ${cand.raw_bio_or_cv_text ?? ""}`.trim();

    const structuredQuestions = [
      `Describe un proyecto real donde aplicaste ${matchedMust[0] ?? normalizedMustHave[0]}: situación, decisión técnica o comercial tuya y métrica final verificable.`,
      missingMust.length > 0
        ? `No aparece evidencia directa de "${missingMust.join(", ")}": ¿cómo cerrarías esa brecha en las primeras 2 semanas?`
        : "Cuéntanos un error o cuello de botella que diagnosticaste recientemente y qué cambiaste para no repetirlo.",
      "Si te incorporaras el lunes con presupuesto/recursos acotados de PYME, ¿qué medirías primero en tus primeros 14 días?",
    ];

    const workSamplePrompt =
      role.work_sample_task && role.work_sample_task.trim()
        ? role.work_sample_task.trim()
        : `Prueba práctica remunerada (45-60 min) para ${role.role_title}: resolver un caso real acotado usando ${role.must_have_skills.slice(0, 2).join(" y ")} con entregable concreto.`;

    return {
      candidate_id: cand.candidate_id,
      full_name: cand.full_name,
      source: cand.source,
      profile_url: safeProfileUrl,
      fit_score_0_to_100: total,
      tier,
      matched_must_have_skills: matchedMust,
      missing_must_have_skills: missingMust,
      matched_nice_to_have_skills: matchedNice,
      years_experience: cand.years_experience ?? null,
      missing_reasons: missingReasons,
      verification_checklist: {
        has_declared_years_experience:
          cand.years_experience !== null && cand.years_experience !== undefined,
        has_verifiable_evidence_links: validEvidence.length > 0,
        zero_missing_must_have_skills: missingMust.length === 0,
        ready_for_paid_work_sample: tier !== "C_gap_or_missing_evidence" || matchedMust.length > 0,
      },
      sanitized_summary: sanitizeUntrustedText(rawPreview.slice(0, 600)),
      structured_interview_questions: structuredQuestions,
      work_sample_prompt: workSamplePrompt,
    };
  });

  reports.sort((a, b) => b.fit_score_0_to_100 - a.fit_score_0_to_100);

  const tierACandidateIds = reports
    .filter((r) => r.tier === "A_strong_match")
    .map((r) => r.candidate_id);
  const topCand = reports[0] ?? null;
  const runnerUp = reports[1] ?? null;
  const differentialSkills = topCand && runnerUp
    ? topCand.matched_must_have_skills
        .concat(topCand.matched_nice_to_have_skills)
        .filter(
          (sk) =>
            !runnerUp.matched_must_have_skills.includes(sk) &&
            !runnerUp.matched_nice_to_have_skills.includes(sk),
        )
    : [];

  if (store && reports.length > 0) {
    const serialized = JSON.stringify({
      role: role.role_title,
      top: reports.slice(0, 5).map((r) => ({ id: r.candidate_id, score: r.fit_score_0_to_100 })),
    });
    const hash = `sha256:${sha256(serialized)}`;
    if (!store.findKnowledgeSourceByHash(params.workspaceId, params.businessId, hash)) {
      const ts = nowUtc();
      const scope: KnowledgeSource["scope"] =
        params.businessId !== null ? "business_private" : "public_reference";
      const ks: KnowledgeSource = {
        id: `ks_hire_${hash.slice(7, 21)}`,
        workspace_id: params.workspaceId,
        schema_version: "1.0",
        created_at: ts,
        updated_at: ts,
        created_by: params.actor,
        business_id: params.businessId,
        scope,
        kind: "talent_ranking_rubric",
        title: `Candidate Ranking: ${role.role_title}`,
        author: params.actor,
        original_uri: "internal://talent/ranking",
        received_at: ts,
        published_at: null,
        content_hash: hash,
        language: role.target_languages?.[0] ?? "es",
        access_status: "accessible",
        usage_scope: scope === "business_private" ? "business_research_only" : "public_reference",
        raw_asset_id: null,
      };
      store.saveEntity(params.workspaceId, params.businessId, "O07_KnowledgeSource", ks);
    }
  }

  return {
    status: "ok",
    role_title: role.role_title,
    evaluated_count: reports.length,
    methodology:
      "MC-107 Structured Hiring Rubric (50% must-have skills, 15% nice-to-have, 15% experience, 10% public evidence, 10% locale/language; Schmidt & Hunter work-sample + structured interview follow-up)",
    comparison_summary: {
      tier_a_candidate_ids: tierACandidateIds,
      top_candidate_id: topCand?.candidate_id ?? null,
      runner_up_differential_skills: differentialSkills,
      hiring_readiness_note:
        tierACandidateIds.length > 0
          ? `${tierACandidateIds.length} candidato(s) en Tier A listos para prueba práctica remunerada (work sample) y entrevista estructurada.`
          : "Ningún candidato cumple 100% en Tier A: validar brechas antes de extender oferta (no inventar experiencia faltante).",
    },
    ranked_candidates: reports,
  };
}
