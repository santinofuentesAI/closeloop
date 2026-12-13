import crypto from "node:crypto";
import {
  KnowledgeSource,
  SourceFragment,
  nowUtc,
} from "../contracts/index.js";
import { MarketingStore } from "../workflows/store.js";
import { sanitizeUntrustedText } from "../connectors/apify/research.js";
import { isBlockedPrivateTarget, parsePublicHttpUrl, readCappedBody, safeFetchPublicUrl } from "../utils/url-safety.js";

export type BotAccessDecision = "allowed" | "disallowed" | "unknown";

export interface RobotsBotEvaluation {
  bot: string;
  role: "search_index" | "ai_search_retrieval" | "ai_user_fetch" | "ai_training";
  decision: BotAccessDecision;
  matched_rule: string | null;
}

export interface AuditWebPresenceInput {
  workspaceId: string;
  businessId: string | null;
  actor: string;
  url: string;
  googleBusinessProfileUrl?: string | null;
  gbpHasUtmTracking?: boolean | null;
  searchConsoleVerified?: boolean | null;
  bingWebmasterVerified?: boolean | null;
  checkLlmsTxt?: boolean;
  fetchImpl?: typeof fetch;
}

export interface AuditRecommendation {
  severity: "critical" | "high" | "medium" | "info";
  pillar: "seo_technical" | "aeo_structure" | "geo_ai_indexing" | "gbp_local" | "social_search";
  code: string;
  message: string;
}

export interface WebPresenceAuditResult {
  status: "ok" | "blocked_by_waf" | "provider_unavailable" | "invalid_input";
  missing_reason: string;
  audited_url: string;
  http_status: number | null;
  indexable: boolean | null;
  score: number | null;
  pillar_scores: {
    seo_technical: number;
    aeo_structure: number;
    geo_ai_indexing: number;
    gbp_local: number;
  } | null;
  crawlers: {
    robots_txt_found: boolean;
    robots_txt_status: number | null;
    bots: RobotsBotEvaluation[];
    sitemap_found: boolean;
    sitemap_url: string | null;
    llms_txt_found: boolean | null;
    llms_txt_note: string;
  };
  page_signals: {
    title_preview: string | null;
    meta_description_present: boolean;
    canonical_url: string | null;
    meta_robots: string | null;
    meta_googlebot: string | null;
    meta_bingbot: string | null;
    x_robots_tag: string | null;
    noindex_detected: boolean;
    bing_noindex_detected: boolean;
    h1_count: number;
    question_headings_count: number;
    visible_word_count: number;
    likely_empty_spa: boolean;
    json_ld_types: string[];
    json_ld_parse_errors: number;
  } | null;
  geo_content_signals: {
    numeric_data_points_count: number;
    citation_or_quote_signals_count: number;
    aeo_lists_and_tables_count: number;
    keyword_stuffing_risk: boolean;
    repeated_keyword_candidate: string | null;
  } | null;
  gbp_signals: {
    profile_url_provided: boolean;
    utm_tracking_verified: boolean | null;
    search_console_verified: boolean | null;
    bing_webmaster_verified: boolean | null;
  };
  recommendations: AuditRecommendation[];
  priority_action_plan?: Array<{
    priority: number;
    severity: AuditRecommendation["severity"];
    code: string;
    action: string;
    implementation_hint: string;
  }>;
  source: KnowledgeSource | null;
  fragment: SourceFragment | null;
}

interface RobotsRule {
  type: "allow" | "disallow";
  pattern: string;
}

interface RobotsGroup {
  userAgents: string[];
  rules: RobotsRule[];
}

const TRACKED_BOTS: Array<{ bot: string; role: RobotsBotEvaluation["role"] }> = [
  { bot: "Googlebot", role: "search_index" },
  { bot: "Bingbot", role: "search_index" },
  { bot: "OAI-SearchBot", role: "ai_search_retrieval" },
  { bot: "ChatGPT-User", role: "ai_user_fetch" },
  { bot: "PerplexityBot", role: "ai_search_retrieval" },
  { bot: "GPTBot", role: "ai_training" },
];

/**
 * Parses robots.txt according to RFC 9309 grouping rules.
 */
export function parseRobotsTxt(raw: string): { groups: RobotsGroup[]; sitemaps: string[] } {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];

  let currentAgents: string[] = [];
  let currentRules: RobotsRule[] = [];
  let seeingRules = false;

  const flushGroup = () => {
    if (currentAgents.length > 0) {
      groups.push({ userAgents: currentAgents, rules: currentRules });
    }
    currentAgents = [];
    currentRules = [];
    seeingRules = false;
  };

  for (const rawLine of raw.split(/\r?\n/)) {
    const noComment = rawLine.split("#")[0]?.trim() ?? "";
    if (!noComment) continue;

    const colonIdx = noComment.indexOf(":");
    if (colonIdx === -1) continue;

    const field = noComment.slice(0, colonIdx).trim().toLowerCase();
    const value = noComment.slice(colonIdx + 1).trim();

    if (field === "sitemap") {
      if (value) sitemaps.push(value);
      continue;
    }

    if (field === "user-agent") {
      if (seeingRules) {
        flushGroup();
      }
      if (value) {
        currentAgents.push(value.toLowerCase());
      }
      continue;
    }

    if (field === "allow" || field === "disallow") {
      if (currentAgents.length === 0) continue;
      seeingRules = true;
      currentRules.push({ type: field, pattern: value });
    }
  }

  flushGroup();
  return { groups, sitemaps };
}

function matchesRobotsPattern(pathWithQuery: string, pattern: string): boolean {
  if (pattern === "") return false;
  let anchoredEnd = false;
  let cleanPattern = pattern;
  if (cleanPattern.endsWith("$")) {
    anchoredEnd = true;
    cleanPattern = cleanPattern.slice(0, -1);
  }
  const escaped = cleanPattern
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  const regex = new RegExp(`^${escaped}${anchoredEnd ? "$" : ""}`);
  return regex.test(pathWithQuery);
}

/**
 * Evaluates whether a bot is allowed to crawl a given path according to parsed robots.txt.
 */
export function evaluateBotRobotsAccess(
  parsed: { groups: RobotsGroup[] },
  botName: string,
  pathWithQuery: string
): { decision: BotAccessDecision; matchedRule: string | null } {
  const lowerBot = botName.toLowerCase();
  const specificGroups = parsed.groups.filter((g) =>
    g.userAgents.some((ua) => ua === lowerBot)
  );
  const targetGroups =
    specificGroups.length > 0
      ? specificGroups
      : parsed.groups.filter((g) => g.userAgents.includes("*"));

  if (targetGroups.length === 0) {
    return { decision: "allowed", matchedRule: null };
  }

  let bestMatch: { type: "allow" | "disallow"; pattern: string; length: number } | null = null;
  for (const group of targetGroups) {
    for (const rule of group.rules) {
      if (rule.type === "disallow" && rule.pattern === "") {
        continue;
      }
      if (matchesRobotsPattern(pathWithQuery, rule.pattern)) {
        const len = rule.pattern.length;
        if (
          !bestMatch ||
          len > bestMatch.length ||
          (len === bestMatch.length && rule.type === "allow" && bestMatch.type === "disallow")
        ) {
          bestMatch = { type: rule.type, pattern: rule.pattern, length: len };
        }
      }
    }
  }

  if (!bestMatch) {
    return { decision: "allowed", matchedRule: null };
  }

  return {
    decision: bestMatch.type === "allow" ? "allowed" : "disallowed",
    matchedRule: `${bestMatch.type === "allow" ? "Allow" : "Disallow"}: ${bestMatch.pattern}`,
  };
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'");
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function getMetaContent(html: string, name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+name=["']${escaped}["'][^>]*content=["']([^"']*)["'][^>]*>`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*name=["']${escaped}["'][^>]*>`, "i"),
  ];
  for (const re of patterns) {
    const match = html.match(re);
    if (match?.[1] !== undefined) return match[1].trim();
  }
  return null;
}

function extractJsonLdTypes(html: string): { types: string[]; parseErrors: number } {
  const types = new Set<string>();
  let parseErrors = 0;
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

  const collectFromNode = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) collectFromNode(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    const rawType = obj["@type"];
    if (typeof rawType === "string" && rawType.trim()) {
      types.add(rawType.trim());
    } else if (Array.isArray(rawType)) {
      for (const t of rawType) {
        if (typeof t === "string" && t.trim()) types.add(t.trim());
      }
    }
    if (Array.isArray(obj["@graph"])) {
      for (const g of obj["@graph"]) collectFromNode(g);
    }
  };

  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const body = match[1]?.trim() ?? "";
    if (!body) continue;
    try {
      const parsed = JSON.parse(body) as unknown;
      collectFromNode(parsed);
    } catch {
      parseErrors += 1;
    }
  }

  return { types: [...types], parseErrors };
}

function isWafOrCaptchaBlock(status: number, html: string, headers: Headers): boolean {
  if (status === 403 || status === 429) return true;
  const cfMitigated = headers.get("cf-mitigated") ?? "";
  if (cfMitigated.toLowerCase().includes("challenge")) return true;
  const lower = html.toLowerCase();
  const wafMarkers = [
    "just a moment...",
    "attention required! | cloudflare",
    "cf-turnstile",
    "verify you are human",
    "g-recaptcha",
    "hcaptcha",
  ];
  return status >= 400 && wafMarkers.some((m) => lower.includes(m));
}

const STUFFING_STOPWORDS = new Set([
  "sobre", "entre", "desde", "hasta", "donde", "cuando", "quien", "porque", "para", "como",
  "todos", "todas", "tiene", "tienen", "puede", "pueden", "nuestro", "nuestra", "nuestros",
  "nuestras", "estar", "estos", "estas", "about", "which", "where", "there", "their", "these",
  "those", "would", "could", "should", "with", "from", "that", "this", "your", "have", "more",
]);

function analyzeGeoContentSignals(
  html: string,
  visibleText: string,
  targetHostname: string
): NonNullable<WebPresenceAuditResult["geo_content_signals"]> {
  // Statistics Addition (Aggarwal et al., KDD 2024): numbers with context, currency, %, years, durations
  const numericMatches = visibleText.match(
    /(?:[$₡€]\s?\d[\d.,]*|\b\d+(?:[.,]\d+)?\s?(?:%|ms|min|mins|minutos|horas|d[ií]as|años|meses|px|crc|usd|mxn)\b|\b20[2-3]\d\b)/gi
  );
  const numericDataPointsCount = numericMatches?.length ?? 0;

  // Quotation Addition & Cite Sources (Aggarwal et al., KDD 2024)
  const quoteTagsCount =
    (html.match(/<(blockquote|cite)\b/gi)?.length ?? 0);
  const hrefMatches = [...html.matchAll(/<a\b[^>]+href=["'](https?:\/\/[^"']+)["']/gi)];
  let externalAuthorityLinks = 0;
  for (const m of hrefMatches) {
    try {
      const linkHost = new URL(m[1] ?? "").hostname.toLowerCase();
      if (linkHost && linkHost !== targetHostname.toLowerCase()) {
        externalAuthorityLinks += 1;
      }
    } catch {
      // ignore malformed href
    }
  }
  const citationOrQuoteSignalsCount = quoteTagsCount + externalAuthorityLinks;

  // AEO structural lists and tables
  const aeoListsAndTablesCount =
    html.match(/<(table|ul|ol)\b/gi)?.length ?? 0;

  // Keyword stuffing detector (filtering stopwords & requiring meaningful length + count)
  const words = visibleText
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 5 && !STUFFING_STOPWORDS.has(w) && !/^\d+$/.test(w));

  const counts = new Map<string, number>();
  for (const w of words) {
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }

  let topWord: string | null = null;
  let topCount = 0;
  for (const [w, count] of counts.entries()) {
    if (count > topCount) {
      topCount = count;
      topWord = w;
    }
  }

  const ratio = words.length > 0 ? topCount / words.length : 0;
  const keywordStuffingRisk = words.length >= 25 && topCount >= 6 && ratio >= 0.08;

  return {
    numeric_data_points_count: numericDataPointsCount,
    citation_or_quote_signals_count: citationOrQuoteSignalsCount,
    aeo_lists_and_tables_count: aeoListsAndTablesCount,
    keyword_stuffing_risk: keywordStuffingRisk,
    repeated_keyword_candidate: keywordStuffingRisk ? topWord : null,
  };
}

function analyzeHtmlSignals(
  html: string,
  headers: Headers,
  targetHostname: string
): {
  pageSignals: NonNullable<WebPresenceAuditResult["page_signals"]>;
  geoContentSignals: NonNullable<WebPresenceAuditResult["geo_content_signals"]>;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const titleRaw = titleMatch?.[1] ? stripTags(titleMatch[1]) : null;
  const metaDesc = getMetaContent(html, "description");
  const metaRobots = getMetaContent(html, "robots");
  const metaGooglebot = getMetaContent(html, "googlebot");
  const metaBingbot = getMetaContent(html, "bingbot");
  const xRobotsTag = headers.get("x-robots-tag");

  const canonicalMatch =
    html.match(/<link[^>]+rel=["'][^"']*\bcanonical\b[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>/i) ??
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]*rel=["'][^"']*\bcanonical\b[^"']*["'][^>]*>/i);
  const canonicalUrl = canonicalMatch?.[1]?.trim() ?? null;

  const h1Matches = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
  const subHeadings = [...html.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)].map((m) =>
    stripTags(m[1] ?? "")
  );

  const questionStartRe = /^(cómo|como|qué|que|cuánto|cuanto|cuál|cual|dónde|donde|por qué|por que|how|what|why|when|where|which|who|can|does|is)\b/i;
  const questionHeadingsCount = subHeadings.filter(
    (h) => h.includes("?") || h.includes("¿") || questionStartRe.test(h)
  ).length;

  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const bodyContent = bodyMatch?.[1] ?? html;
  const cleanedBody = bodyContent
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, " ");
  const visibleText = stripTags(cleanedBody);
  const visibleWordCount = visibleText ? visibleText.split(/\s+/).filter(Boolean).length : 0;

  const hasSpaShell = /<div[^>]+id=["'](root|app|__next)["'][^>]*>\s*<\/div>/i.test(html);
  const likelyEmptySpa = visibleWordCount < 40 && (hasSpaShell || /<script\b/i.test(html));

  const noindexDetected =
    /\b(noindex|none)\b/i.test(metaRobots ?? "") ||
    /\b(noindex|none)\b/i.test(metaGooglebot ?? "") ||
    /\b(noindex|none)\b/i.test(xRobotsTag ?? "");
  const bingNoindexDetected = /\b(noindex|none)\b/i.test(metaBingbot ?? "");

  const jsonLd = extractJsonLdTypes(html);
  const geoContentSignals = analyzeGeoContentSignals(html, visibleText, targetHostname);

  return {
    pageSignals: {
      title_preview: titleRaw ? titleRaw.slice(0, 140) : null,
      meta_description_present: Boolean(metaDesc && metaDesc.length > 0),
      canonical_url: canonicalUrl,
      meta_robots: metaRobots,
      meta_googlebot: metaGooglebot,
      meta_bingbot: metaBingbot,
      x_robots_tag: xRobotsTag,
      noindex_detected: noindexDetected,
      bing_noindex_detected: bingNoindexDetected,
      h1_count: h1Matches.length,
      question_headings_count: questionHeadingsCount,
      visible_word_count: visibleWordCount,
      likely_empty_spa: likelyEmptySpa,
      json_ld_types: jsonLd.types,
      json_ld_parse_errors: jsonLd.parseErrors,
    },
    geoContentSignals,
  };
}

function buildRecommendationsAndScore(params: {
  signals: NonNullable<WebPresenceAuditResult["page_signals"]>;
  geoContentSignals: NonNullable<WebPresenceAuditResult["geo_content_signals"]>;
  bots: RobotsBotEvaluation[];
  robotsTxtStatus: number | null;
  sitemapFound: boolean;
  googleBusinessProfileUrl: string | null;
  gbpHasUtmTracking: boolean | null;
  searchConsoleVerified: boolean | null;
  bingWebmasterVerified: boolean | null;
}): {
  recommendations: AuditRecommendation[];
  score: number;
  pillarScores: NonNullable<WebPresenceAuditResult["pillar_scores"]>;
} {
  const recommendations: AuditRecommendation[] = [];
  const { signals, geoContentSignals, bots, robotsTxtStatus, sitemapFound } = params;

  // 1. SEO Technical (max 30)
  let seoScore = 30;
  if (signals.noindex_detected) {
    seoScore -= 25;
    recommendations.push({
      severity: "critical",
      pillar: "seo_technical",
      code: "NOINDEX_DETECTED",
      message: "La página tiene directiva noindex (meta robots/googlebot o X-Robots-Tag). Ni Google ni AI Overviews la mostrarán.",
    });
  }
  if (signals.bing_noindex_detected) {
    seoScore -= 10;
    recommendations.push({
      severity: "critical",
      pillar: "geo_ai_indexing",
      code: "BING_NOINDEX_DETECTED",
      message: "Se detectó <meta name=\"bingbot\" content=\"noindex\">: bloquea el índice de Bing y afecta directamente a ChatGPT Search (MC-72).",
    });
  }
  if (robotsTxtStatus !== null && robotsTxtStatus >= 500) {
    seoScore -= 10;
    recommendations.push({
      severity: "critical",
      pillar: "seo_technical",
      code: "ROBOTS_TXT_5XX",
      message: `robots.txt devolvió HTTP ${robotsTxtStatus}. Bajo RFC 9309, errores 5xx en robots.txt detienen el rastreo de buscadores y bots de IA.`,
    });
  } else if (robotsTxtStatus === 403 || robotsTxtStatus === 429) {
    seoScore -= 8;
    recommendations.push({
      severity: "critical",
      pillar: "geo_ai_indexing",
      code: "ROBOTS_TXT_BLOCKED",
      message: `robots.txt devolvió HTTP ${robotsTxtStatus} (posible WAF); los crawlers no pueden confirmar permisos de rastreo.`,
    });
  }
  if (signals.likely_empty_spa) {
    seoScore -= 15;
    recommendations.push({
      severity: "critical",
      pillar: "seo_technical",
      code: "EMPTY_SPA_NO_SSR",
      message: `Solo se detectaron ${signals.visible_word_count} palabras en el HTML inicial. Usa SSR/SSG para que Google, Bing, OAI-SearchBot y PerplexityBot lean el contenido sin depender de JS.`,
    });
  }
  if (!signals.title_preview || signals.h1_count === 0) {
    seoScore -= 5;
    recommendations.push({
      severity: "high",
      pillar: "seo_technical",
      code: "MISSING_TITLE_OR_H1",
      message: "Falta <title> o <h1> claro con la propuesta y ubicación/servicio principal.",
    });
  }
  if (!signals.meta_description_present || !signals.canonical_url) {
    seoScore -= 4;
    recommendations.push({
      severity: "medium",
      pillar: "seo_technical",
      code: "MISSING_CANONICAL_OR_DESCRIPTION",
      message: "Agregar meta description clara y <link rel=\"canonical\"> para evitar duplicidad de URLs.",
    });
  }
  if (!sitemapFound) {
    seoScore -= 4;
    recommendations.push({
      severity: "medium",
      pillar: "seo_technical",
      code: "MISSING_SITEMAP",
      message: "No se encontró sitemap.xml accesible; publícalo y envíalo en Google Search Console y Bing Webmaster Tools.",
    });
  }

  // 2. AEO Structure (max 25)
  let aeoScore = 25;
  if (signals.question_headings_count === 0) {
    aeoScore -= 10;
    recommendations.push({
      severity: "high",
      pillar: "aeo_structure",
      code: "NO_QUESTION_HEADINGS",
      message: "Añade encabezados H2/H3 en formato pregunta y responde directo en las primeras 1-2 frases (AEO).",
    });
  }
  if (signals.json_ld_types.length === 0) {
    aeoScore -= 10;
    recommendations.push({
      severity: "high",
      pillar: "aeo_structure",
      code: "MISSING_JSON_LD",
      message: "Incluye JSON-LD Schema.org (LocalBusiness/Organization + Offer/Product/Service) para desambiguar entidad, moneda y ubicación.",
    });
  } else if (signals.json_ld_types.includes("FAQPage") && signals.json_ld_types.length === 1) {
    recommendations.push({
      severity: "info",
      pillar: "aeo_structure",
      code: "FAQPAGE_ONLY_NOTE",
      message: "Se detectó solo FAQPage: recuerda que Google restringió rich snippets de FAQPage para sitios comerciales; añade LocalBusiness/Organization/Offer (MC-70).",
    });
  }
  if (signals.json_ld_parse_errors > 0) {
    aeoScore -= 5;
    recommendations.push({
      severity: "high",
      pillar: "aeo_structure",
      code: "INVALID_JSON_LD",
      message: `Se detectaron ${signals.json_ld_parse_errors} bloques JSON-LD con sintaxis JSON inválida.`,
    });
  }
  if (!signals.likely_empty_spa && geoContentSignals.aeo_lists_and_tables_count === 0) {
    recommendations.push({
      severity: "info",
      pillar: "aeo_structure",
      code: "AEO_NO_LISTS_OR_TABLES",
      message: "Agregar tablas comparativas (<table>) o listas ordenadas (<ul>/<ol>) bajo Answer Blocks de 40-60 palabras mejora la extracción AEO/RAG (MC-82).",
    });
  }

  // 3. GEO / AI Search Indexing (max 30)
  let geoScore = 30;
  const blockedSearchBots = bots.filter(
    (b) => b.role !== "ai_training" && b.decision === "disallowed"
  );
  for (const blocked of blockedSearchBots) {
    const penalty = blocked.bot === "OAI-SearchBot" || blocked.bot === "Googlebot" || blocked.bot === "Bingbot" ? 9 : 4;
    geoScore -= penalty;
    recommendations.push({
      severity: "critical",
      pillar: "geo_ai_indexing",
      code: `BOT_DISALLOWED_${blocked.bot.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`,
      message: `robots.txt bloquea a ${blocked.bot} (${blocked.matched_rule ?? "Disallow"}). Esto impide indexación/citación en ese buscador o motor IA.`,
    });
  }

  if (geoContentSignals.keyword_stuffing_risk) {
    geoScore -= 6;
    recommendations.push({
      severity: "high",
      pillar: "geo_ai_indexing",
      code: "GEO_KEYWORD_STUFFING_RISK",
      message: `Repetición excesiva del término "${geoContentSignals.repeated_keyword_candidate ?? ""}". Según Aggarwal et al. (KDD 2024, MC-79), el keyword stuffing reduce visibilidad en motores generativos.`,
    });
  }

  if (!signals.likely_empty_spa && geoContentSignals.numeric_data_points_count === 0) {
    geoScore -= 3;
    recommendations.push({
      severity: "medium",
      pillar: "geo_ai_indexing",
      code: "GEO_LOW_CONCRETE_DATA",
      message: "No se detectaron cifras concretas (precios, %, plazos o métricas). Añadir estadísticas verificables y citas aumenta hasta +40% la citabilidad GEO (KDD 2024, MC-79).",
    });
  }

  if (!signals.likely_empty_spa && geoContentSignals.citation_or_quote_signals_count === 0) {
    recommendations.push({
      severity: "info",
      pillar: "geo_ai_indexing",
      code: "GEO_NO_CITATIONS_OR_QUOTES",
      message: "Sin citas de expertos (<blockquote>/<cite>) ni enlaces a fuentes externas de respaldo; añadir atribución verificable mejora citación en ChatGPT/Perplexity (MC-79).",
    });
  }

  if (params.bingWebmasterVerified !== true) {
    geoScore -= 5;
    recommendations.push({
      severity: "high",
      pillar: "geo_ai_indexing",
      code: "BING_WEBMASTER_UNVERIFIED",
      message:
        params.bingWebmasterVerified === false
          ? "Bing Webmaster Tools no verificado: ChatGPT Search se apoya en el índice de Bing (MC-72)."
          : "No se confirmó si Bing Webmaster Tools está verificado (missing_reason: pendiente confirmación humana; ChatGPT Search depende de Bing).",
    });
  }
  recommendations.push({
    severity: "info",
    pillar: "geo_ai_indexing",
    code: "GEO_INDEXNOW_RECOMMENDED",
    message: "Configura IndexNow (api.indexnow.org) al publicar o actualizar URLs para acelerar indexación en Bing y recuperación en ChatGPT Search (MC-80).",
  });
  if (params.searchConsoleVerified !== true) {
    geoScore -= 4;
    recommendations.push({
      severity: "high",
      pillar: "geo_ai_indexing",
      code: "GSC_UNVERIFIED",
      message:
        params.searchConsoleVerified === false
          ? "Google Search Console no verificado: imprescindible para monitorear indexación y AI Overviews (MC-71)."
          : "No se confirmó si Google Search Console está verificado (missing_reason: pendiente confirmación humana).",
    });
  }

  // 4. Google Business Profile / Local (max 15)
  let gbpScore = 15;
  if (!params.googleBusinessProfileUrl) {
    gbpScore -= 10;
    recommendations.push({
      severity: "high",
      pillar: "gbp_local",
      code: "MISSING_GBP_PROFILE",
      message: "Falta registrar URL de Google Business Profile para cobertura local (Relevancia, Distancia y Prominencia, MC-75).",
    });
  } else if (params.gbpHasUtmTracking !== true) {
    gbpScore -= 5;
    recommendations.push({
      severity: "medium",
      pillar: "gbp_local",
      code: "GBP_MISSING_UTM_TRACKING",
      message: "Añade UTMs (utm_source=google&utm_medium=organic&utm_campaign=gbp) en el enlace de Google Business Profile para medir ventas reales en AgentCrm.",
    });
  }

  recommendations.push({
    severity: "info",
    pillar: "social_search",
    code: "SOCIAL_SEARCH_ALIGNMENT",
    message: "En piezas 9:16 (HyperFrames) incluye la palabra clave en voz (ASR), texto dentro de zona segura (OCR) y caption para capturar búsquedas posteriores (MC-63 / MC-76).",
  });

  const clampedSeo = Math.max(0, seoScore);
  const clampedAeo = Math.max(0, aeoScore);
  const clampedGeo = Math.max(0, geoScore);
  const clampedGbp = Math.max(0, gbpScore);

  return {
    recommendations,
    score: clampedSeo + clampedAeo + clampedGeo + clampedGbp,
    pillarScores: {
      seo_technical: clampedSeo,
      aeo_structure: clampedAeo,
      geo_ai_indexing: clampedGeo,
      gbp_local: clampedGbp,
    },
  };
}

/**
 * Audits a public URL for SEO, AEO, GEO (ChatGPT Search / Bing / Perplexity / Google AI Overviews),
 * and Google Business Profile readiness without fabricating metrics (G02, G04, G12).
 */
export async function auditWebPresence(
  store: MarketingStore | null,
  input: AuditWebPresenceInput
): Promise<WebPresenceAuditResult> {
  let targetUrl: URL;
  try {
    targetUrl = parsePublicHttpUrl(input.url);
  } catch (err) {
    return {
      status: "invalid_input",
      missing_reason: `URL inválida: ${err instanceof Error ? err.message : "unknown"}`,
      audited_url: input.url,
      http_status: null,
      indexable: null,
      score: null,
      pillar_scores: null,
      crawlers: {
        robots_txt_found: false,
        robots_txt_status: null,
        bots: [],
        sitemap_found: false,
        sitemap_url: null,
        llms_txt_found: null,
        llms_txt_note: "No evaluado por URL inválida.",
      },
      page_signals: null,
      geo_content_signals: null,
      gbp_signals: {
        profile_url_provided: Boolean(input.googleBusinessProfileUrl),
        utm_tracking_verified: input.gbpHasUtmTracking ?? null,
        search_console_verified: input.searchConsoleVerified ?? null,
        bing_webmaster_verified: input.bingWebmasterVerified ?? null,
      },
      recommendations: [],
      source: null,
      fragment: null,
    };
  }

  const fetchFn = input.fetchImpl ?? fetch;
  const origin = targetUrl.origin;
  const pathWithQuery = `${targetUrl.pathname || "/"}${targetUrl.search}`;

  const fetchWithTimeout = (url: string) =>
    safeFetchPublicUrl(
      url,
      {
        method: "GET",
        signal: AbortSignal.timeout(10000),
      },
      fetchFn
    );

  // 1. Fetch main page
  let pageRes: Response;
  let pageHtml = "";
  try {
    pageRes = await fetchWithTimeout(targetUrl.toString());
    pageHtml = await readCappedBody(pageRes);
  } catch (err) {
    return {
      status: "provider_unavailable",
      missing_reason: `Error de red consultando ${targetUrl.toString()}: ${err instanceof Error ? err.message : "unknown"}`,
      audited_url: targetUrl.toString(),
      http_status: null,
      indexable: null,
      score: null,
      pillar_scores: null,
      crawlers: {
        robots_txt_found: false,
        robots_txt_status: null,
        bots: [],
        sitemap_found: false,
        sitemap_url: null,
        llms_txt_found: null,
        llms_txt_note: "No evaluado por fallo de red.",
      },
      page_signals: null,
      geo_content_signals: null,
      gbp_signals: {
        profile_url_provided: Boolean(input.googleBusinessProfileUrl),
        utm_tracking_verified: input.gbpHasUtmTracking ?? null,
        search_console_verified: input.searchConsoleVerified ?? null,
        bing_webmaster_verified: input.bingWebmasterVerified ?? null,
      },
      recommendations: [],
      source: null,
      fragment: null,
    };
  }

  if (isWafOrCaptchaBlock(pageRes.status, pageHtml, pageRes.headers)) {
    return {
      status: "blocked_by_waf",
      missing_reason: `Acceso bloqueado por WAF/CAPTCHA (HTTP ${pageRes.status}). Si ocurre con bots de búsqueda, ChatGPT Search/Google/Perplexity tampoco podrán indexar la página.`,
      audited_url: targetUrl.toString(),
      http_status: pageRes.status,
      indexable: false,
      score: 0,
      pillar_scores: { seo_technical: 0, aeo_structure: 0, geo_ai_indexing: 0, gbp_local: 0 },
      crawlers: {
        robots_txt_found: false,
        robots_txt_status: null,
        bots: [],
        sitemap_found: false,
        sitemap_url: null,
        llms_txt_found: null,
        llms_txt_note: "Bloqueado por WAF en destino.",
      },
      page_signals: null,
      geo_content_signals: null,
      gbp_signals: {
        profile_url_provided: Boolean(input.googleBusinessProfileUrl),
        utm_tracking_verified: input.gbpHasUtmTracking ?? null,
        search_console_verified: input.searchConsoleVerified ?? null,
        bing_webmaster_verified: input.bingWebmasterVerified ?? null,
      },
      recommendations: [
        {
          severity: "critical",
          pillar: "geo_ai_indexing",
          code: "WAF_CHALLENGE_DETECTED",
          message: `El servidor devolvió HTTP ${pageRes.status} / challenge anti-bot. Permitir Googlebot, Bingbot, OAI-SearchBot y PerplexityBot en WAF/Cloudflare.`,
        },
      ],
      source: null,
      fragment: null,
    };
  }

  // 2. Fetch robots.txt
  let robotsFound = false;
  let robotsStatus: number | null = null;
  let parsedRobots: { groups: RobotsGroup[]; sitemaps: string[] } = { groups: [], sitemaps: [] };
  try {
    const robotsRes = await fetchWithTimeout(`${origin}/robots.txt`);
    robotsStatus = robotsRes.status;
    if (robotsRes.ok) {
      robotsFound = true;
      parsedRobots = parseRobotsTxt(await robotsRes.text());
    }
  } catch {
    robotsStatus = null;
  }

  const robotsIndeterminate =
    robotsStatus !== null && (robotsStatus >= 500 || robotsStatus === 403 || robotsStatus === 429);
  const bots: RobotsBotEvaluation[] = TRACKED_BOTS.map(({ bot, role }) => {
    if (robotsIndeterminate) {
      return {
        bot,
        role,
        decision: "unknown" as BotAccessDecision,
        matched_rule: `HTTP ${robotsStatus}`,
      };
    }
    const evalRes = robotsFound
      ? evaluateBotRobotsAccess(parsedRobots, bot, pathWithQuery)
      : { decision: "allowed" as BotAccessDecision, matchedRule: null };
    return {
      bot,
      role,
      decision: evalRes.decision,
      matched_rule: evalRes.matchedRule,
    };
  });

  // 3. Check sitemap.xml (validate host safety before fetching)
  let candidateSitemap = `${origin}/sitemap.xml`;
  if (parsedRobots.sitemaps[0]) {
    try {
      const smUrl = new URL(parsedRobots.sitemaps[0], origin);
      if ((smUrl.protocol === "http:" || smUrl.protocol === "https:") && !isBlockedPrivateTarget(smUrl)) {
        candidateSitemap = smUrl.toString();
      }
    } catch {
      // keep default origin sitemap
    }
  }
  let sitemapFound = false;
  try {
    const smRes = await fetchWithTimeout(candidateSitemap);
    if (smRes.ok) {
      const smText = await smRes.text();
      sitemapFound = /<(urlset|sitemapindex)\b/i.test(smText);
    }
  } catch {
    sitemapFound = false;
  }

  // 4. Optional informational /llms.txt check
  let llmsTxtFound: boolean | null = null;
  if (input.checkLlmsTxt) {
    try {
      const llmsRes = await fetchWithTimeout(`${origin}/llms.txt`);
      llmsTxtFound = llmsRes.ok && (await llmsRes.text()).trim().length > 0;
    } catch {
      llmsTxtFound = false;
    }
  }

  // 5. Analyze HTML signals
  const { pageSignals: signals, geoContentSignals } = analyzeHtmlSignals(
    pageHtml,
    pageRes.headers,
    targetUrl.hostname
  );
  const googleAllowed = bots.find((b) => b.bot === "Googlebot")?.decision === "allowed";
  const indexable = pageRes.ok && !signals.noindex_detected && googleAllowed;

  const { recommendations, score, pillarScores } = buildRecommendationsAndScore({
    signals,
    geoContentSignals,
    bots,
    robotsTxtStatus: robotsStatus,
    sitemapFound,
    googleBusinessProfileUrl: input.googleBusinessProfileUrl ?? null,
    gbpHasUtmTracking: input.gbpHasUtmTracking ?? null,
    searchConsoleVerified: input.searchConsoleVerified ?? null,
    bingWebmasterVerified: input.bingWebmasterVerified ?? null,
  });

  // 6. Persist neutralized audit snapshot if store is provided (G01 / G12 / KT05 deduplication)
  let source: KnowledgeSource | null = null;
  let fragment: SourceFragment | null = null;
  if (store) {
    const ts = nowUtc();
    const summarySnapshot = JSON.stringify({
      audited_url: targetUrl.toString(),
      http_status: pageRes.status,
      indexable,
      score,
      pillar_scores: pillarScores,
      signals,
      geo_content_signals: geoContentSignals,
      bots,
      sitemap_found: sitemapFound,
    });
    const hash = `sha256:${crypto.createHash("sha256").update(summarySnapshot).digest("hex")}`;
    const scope: KnowledgeSource["scope"] =
      input.businessId !== null ? "business_private" : "public_reference";

    const existingSource = store.findKnowledgeSourceByHash(
      input.workspaceId,
      input.businessId,
      hash
    );
    if (existingSource) {
      source = existingSource as KnowledgeSource;
      if (input.businessId !== null) {
        const existingFragments = store.listEntities<SourceFragment>(
          input.workspaceId,
          input.businessId,
          "O08_SourceFragment"
        );
        fragment = existingFragments.find((f) => f.source_id === source?.id) ?? null;
      }
    } else {
      source = store.saveEntity<KnowledgeSource>(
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
          kind: "seo_geo_audit",
          title: sanitizeUntrustedText(signals.title_preview ?? targetUrl.hostname),
          author: targetUrl.hostname,
          original_uri: targetUrl.toString(),
          received_at: ts,
          published_at: null,
          content_hash: hash,
          language: "und",
          access_status: pageRes.ok ? "accessible" : "partial",
          usage_scope: scope === "business_private" ? "business_research_only" : "public_reference",
          raw_asset_id: null,
        }
      );

      fragment = store.saveEntity<SourceFragment>(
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
          locator: `web:${targetUrl.hostname}`,
          original_text_or_asset: sanitizeUntrustedText(summarySnapshot),
          extraction_method: "http_html_robots_jsonld_audit",
          modality: "web_summary",
          coverage: "initial_html_only_no_js_execution",
          limitations: [
            "no_search_console_or_bing_api_metrics_without_user_auth",
            "initial_html_evaluated_without_headless_js_render",
          ],
        }
      );
    }
  }

  return {
    status: "ok",
    missing_reason: "",
    audited_url: targetUrl.toString(),
    http_status: pageRes.status,
    indexable,
    score,
    pillar_scores: pillarScores,
    crawlers: {
      robots_txt_found: robotsFound,
      robots_txt_status: robotsStatus,
      bots,
      sitemap_found: sitemapFound,
      sitemap_url: sitemapFound ? candidateSitemap : null,
      llms_txt_found: llmsTxtFound,
      llms_txt_note:
        "Informativo solamente (MC-74): Google ignora llms.txt y no sustituye SSR, sitemap, Search Console ni Bing Webmaster.",
    },
    page_signals: signals,
    geo_content_signals: geoContentSignals,
    gbp_signals: {
      profile_url_provided: Boolean(input.googleBusinessProfileUrl),
      utm_tracking_verified: input.gbpHasUtmTracking ?? null,
      search_console_verified: input.searchConsoleVerified ?? null,
      bing_webmaster_verified: input.bingWebmasterVerified ?? null,
    },
    recommendations,
    priority_action_plan: (() => {
      const rank: Record<AuditRecommendation["severity"], number> = {
        critical: 0,
        high: 1,
        medium: 2,
        info: 3,
      };
      const sorted = [...recommendations].sort((a, b) => rank[a.severity] - rank[b.severity]);
      return sorted.map((rec, idx) => ({
        priority: idx + 1,
        severity: rec.severity,
        code: rec.code,
        action: rec.message,
        implementation_hint:
          rec.code.includes("OAI") || rec.code.includes("AI_BOT")
            ? "Permitir 'User-agent: OAI-SearchBot' y 'User-agent: PerplexityBot' en /robots.txt (Allow: /) sin mezclar con GPTBot."
            : rec.code.includes("GBP") || rec.code.includes("UTM")
              ? "Usar URL en Google Business Profile con '?utm_source=google&utm_medium=organic&utm_campaign=gbp'."
              : rec.code.includes("JSON_LD") || rec.code.includes("SCHEMA")
                ? "Insertar <script type=\"application/ld+json\"> con LocalBusiness/Organization y FAQPage real sin claims falsos."
                : "Aplicar cambio en HTML SSR/head y volver a ejecutar seo_geo_audit para verificar mejora.",
      }));
    })(),
    source,
    fragment,
  };
}
