import fs from "node:fs";
import path from "node:path";
import { Business, Offer } from "../contracts/index.js";
import { MarketingStore } from "../workflows/store.js";
import { sanitizeUntrustedText } from "../connectors/apify/research.js";
import { auditWebPresence, WebPresenceAuditResult } from "../seo/audit.js";
import {
  auditAntiAiSlopWeb,
  AntiSlopWebAuditResult,
  extractWebBrandSignals,
} from "../branding/audit.js";
import {
  COUNTRY_MARKET_SOURCES,
  SupportedCountryCode,
  lookupCountryTaxAndLaws,
} from "../market/country-intelligence.js";
import { safeFetchPublicUrl } from "../utils/url-safety.js";
import { onboardBusiness, OnboardingResult } from "./onboarding.js";
import {
  BusinessStageDiagnosisResult,
  diagnoseBusinessStageAndRouting,
} from "./stage-diagnosis.js";

export interface KickoffInterviewInput {
  workspaceId: string;
  businessId?: string | null;
  actor?: string;
  projectPath?: string | null;
  businessName?: string | null;
  niche?: string | null;
  countryCode?: SupportedCountryCode | null;
  timezone?: string | null;
  reportingCurrency?: string | null;
  commercialOwner?: string | null;
  websiteUrl?: string | null;
  googleBusinessProfileUrl?: string | null;
  socialHandles?: {
    instagram?: string | null;
    tiktok?: string | null;
    facebook?: string | null;
    linkedin?: string | null;
  };
  competitorUrls?: string[];
  weeklyLeadsCapacity?: number | null;
  responseSlaMinutes?: number | null;
  paymentMethods?: string[];
  objectives?: string[];
  typicalSalesCycleDays?: number | null;
  brandTone?: string | null;
  paletteHexes?: string[];
  offer?: {
    audience?: string | null;
    problem?: string | null;
    deliverable?: string | null;
    priceAmountMinor?: number | null;
    variableCostAmountMinor?: number | null;
  };
  discoverOnline?: boolean;
  persistProfile?: boolean;
  fetchImpl?: typeof fetch;
}

export interface KickoffQuestion {
  priority: "high" | "medium" | "low";
  category: "identity" | "web_and_social" | "economics" | "branding_and_trust";
  field_key: string;
  question: string;
  unlocks_tools: string[];
}

export interface WebDiscoveryReport {
  website_audited_url: string | null;
  website_access_status:
    | "accessible"
    | "blocked_by_waf"
    | "unavailable"
    | "invalid_url"
    | "not_provided";
  website_identity_extracted: {
    page_title: string | null;
    meta_description: string | null;
    h1_headline: string | null;
    whatsapp_links_found: string[];
    social_links_found: string[];
    detected_fonts: string[];
    detected_hexes: string[];
  } | null;
  seo_geo_summary: {
    score: number | null;
    indexable: boolean | null;
    top_recommendations: string[];
  } | null;
  anti_slop_summary: AntiSlopWebAuditResult | null;
  public_web_mention: {
    query: string;
    source: "duckduckgo_instant";
    status: "ok" | "empty" | "unavailable";
    summary_sanitized: string | null;
    official_or_reference_url: string | null;
    related_snippets_sanitized: string[];
    missing_reason: string;
  } | null;
}

export interface BusinessKickoffResult {
  status: "ready_for_execution" | "needs_business_answers";
  business_id: string | null;
  business_name: string | null;
  project_manifest_hints: {
    inspected_path: string | null;
    package_name: string | null;
    package_description: string | null;
    homepage_url: string | null;
  };
  web_discovery: WebDiscoveryReport;
  tax_and_legal_preview: {
    country_code: SupportedCountryCode;
    country_name: string;
    primary_tax_portals: Array<{ name: string; domain: string; url: string }>;
    niche_checks: string[];
  } | null;
  persisted_onboarding: OnboardingResult | null;
  interview_questions: KickoffQuestion[];
  stage_diagnosis: BusinessStageDiagnosisResult;
  system_readiness_matrix: {
    core_local_and_open_web: Array<{ module: string; status: "ready"; notes: string }>;
    external_tokens_status: Array<{
      env_var: string;
      status: "configured" | "auth_required";
      unlocks: string;
    }>;
  };
}

interface DuckDuckGoInstantResponse {
  Heading?: string;
  AbstractText?: string;
  AbstractURL?: string;
  RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
}

function readSafeProjectManifest(projectPath?: string | null): BusinessKickoffResult["project_manifest_hints"] {
  if (!projectPath || !projectPath.trim()) {
    return {
      inspected_path: null,
      package_name: null,
      package_description: null,
      homepage_url: null,
    };
  }
  const resolvedDir = path.resolve(projectPath.trim());
  const pkgPath = path.join(resolvedDir, "package.json");
  try {
    if (!fs.existsSync(pkgPath)) {
      return {
        inspected_path: resolvedDir,
        package_name: null,
        package_description: null,
        homepage_url: null,
      };
    }
    const raw = JSON.parse(fs.readFileSync(pkgPath, "utf-8")) as {
      name?: unknown;
      description?: unknown;
      homepage?: unknown;
    };
    return {
      inspected_path: resolvedDir,
      package_name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : null,
      package_description:
        typeof raw.description === "string" && raw.description.trim()
          ? raw.description.trim()
          : null,
      homepage_url:
        typeof raw.homepage === "string" && /^https?:\/\//i.test(raw.homepage.trim())
          ? raw.homepage.trim()
          : null,
    };
  } catch {
    return {
      inspected_path: resolvedDir,
      package_name: null,
      package_description: null,
      homepage_url: null,
    };
  }
}

function asStringOrNull(val: unknown): string | null {
  return typeof val === "string" && val.trim() ? val.trim() : null;
}

function asNumberOrNull(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function asStringArray(val: unknown): string[] {
  return Array.isArray(val) ? val.filter((x): x is string => typeof x === "string") : [];
}

function stripTags(htmlFragment: string): string {
  return htmlFragment.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function extractContactAndSocialUrls(html: string): {
  whatsappLinks: string[];
  socialLinks: string[];
  title: string | null;
  metaDescription: string | null;
  h1: string | null;
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const metaMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*name=["']description["']/i);
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);

  const hrefs = [...html.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1] ?? "");
  const whatsappLinks = [
    ...new Set(
      hrefs.filter((h) => /(?:wa\.me|api\.whatsapp\.com|whatsapp\.com\/send)/i.test(h))
    ),
  ].slice(0, 5);
  const socialLinks = [
    ...new Set(
      hrefs.filter((h) =>
        /(?:instagram\.com|tiktok\.com|facebook\.com|linkedin\.com|youtube\.com|youtu\.be)/i.test(h)
      )
    ),
  ].slice(0, 8);

  return {
    whatsappLinks,
    socialLinks,
    title: titleMatch?.[1] ? sanitizeUntrustedText(stripTags(titleMatch[1])) : null,
    metaDescription: metaMatch?.[1] ? sanitizeUntrustedText(metaMatch[1].trim()) : null,
    h1: h1Match?.[1] ? sanitizeUntrustedText(stripTags(h1Match[1])) : null,
  };
}

async function queryDuckDuckGoInstant(
  fetchFn: typeof fetch,
  query: string
): Promise<WebDiscoveryReport["public_web_mention"]> {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
  try {
    const res = await safeFetchPublicUrl(
      url,
      {
        headers: { "User-Agent": "CloseLoopKickoff/1.0" },
        signal: AbortSignal.timeout(7000),
      },
      fetchFn
    );
    if (!res.ok) {
      return {
        query,
        source: "duckduckgo_instant",
        status: "unavailable",
        summary_sanitized: null,
        official_or_reference_url: null,
        related_snippets_sanitized: [],
        missing_reason: `DuckDuckGo devolvió HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as DuckDuckGoInstantResponse;
    const abstract = data.AbstractText?.trim() ?? "";
    const topics = (data.RelatedTopics ?? [])
      .map((t) => (typeof t.Text === "string" ? t.Text.trim() : ""))
      .filter(Boolean)
      .slice(0, 4);

    if (!abstract && topics.length === 0) {
      return {
        query,
        source: "duckduckgo_instant",
        status: "empty",
        summary_sanitized: null,
        official_or_reference_url: data.AbstractURL?.trim() || null,
        related_snippets_sanitized: [],
        missing_reason:
          "Sin entrada enciclopédica directa en DuckDuckGo Instant Answer; provee URL web o redes para auditar en vivo (G02).",
      };
    }

    return {
      query,
      source: "duckduckgo_instant",
      status: "ok",
      summary_sanitized: abstract ? sanitizeUntrustedText(abstract) : null,
      official_or_reference_url: data.AbstractURL?.trim() || null,
      related_snippets_sanitized: topics.map((t) => sanitizeUntrustedText(t)),
      missing_reason: "",
    };
  } catch (err) {
    return {
      query,
      source: "duckduckgo_instant",
      status: "unavailable",
      summary_sanitized: null,
      official_or_reference_url: null,
      related_snippets_sanitized: [],
      missing_reason: err instanceof Error ? err.message : "network_error",
    };
  }
}

/**
 * Interactive Drop-In Kickoff Engine:
 * Inspects optional project folder + stored CRM/Business context + live web presence,
 * identifies exactly who the business is without inventing missing data (G02/G04),
 * generates prioritized interview questions, audits readiness across all CloseLoop modules,
 * and routes the business to Stage 0..5 with specialist subagents.
 */
export async function runBusinessKickoffInterview(
  store: MarketingStore,
  input: KickoffInterviewInput
): Promise<BusinessKickoffResult> {
  const actor = input.actor ?? "mcp:kickoff";
  const fetchFn = input.fetchImpl ?? fetch;
  const discoverOnline = input.discoverOnline ?? true;
  const manifestHints = readSafeProjectManifest(input.projectPath);

  const existingBiz =
    input.businessId && input.businessId.trim()
      ? store.getEntity<Business>(
          input.workspaceId,
          input.businessId.trim(),
          "O01_Business",
          input.businessId.trim()
        )
      : null;
  const existingOffers =
    input.businessId && input.businessId.trim()
      ? store.listEntities<Offer>(
          input.workspaceId,
          input.businessId.trim(),
          "O03_Offer"
        )
      : [];
  const primaryOffer = existingOffers[0] ?? null;

  const resolvedBusinessId = input.businessId?.trim() || existingBiz?.business_id || null;
  const resolvedName =
    input.businessName?.trim() ||
    existingBiz?.name ||
    manifestHints.package_name ||
    null;
  const resolvedNiche = input.niche?.trim() || existingBiz?.sector || null;
  const resolvedCountry = (
    input.countryCode ||
    (existingBiz?.country && existingBiz.country in COUNTRY_MARKET_SOURCES
      ? (existingBiz.country as SupportedCountryCode)
      : null)
  );
  const resolvedWebsiteUrl =
    input.websiteUrl?.trim() ||
    asStringOrNull(existingBiz?.digital_presence?.website_url) ||
    manifestHints.homepage_url ||
    null;
  const resolvedGbpUrl =
    input.googleBusinessProfileUrl?.trim() ||
    asStringOrNull(existingBiz?.digital_presence?.google_business_profile_url) ||
    null;

  // Live Web Discovery & Audit
  let websiteAccessStatus: WebDiscoveryReport["website_access_status"] = resolvedWebsiteUrl
    ? "unavailable"
    : "not_provided";
  let extractedIdentity: WebDiscoveryReport["website_identity_extracted"] = null;
  let seoSummary: WebDiscoveryReport["seo_geo_summary"] = null;
  let antiSlopSummary: AntiSlopWebAuditResult | null = null;
  let seoAuditResult: WebPresenceAuditResult | null = null;

  if (discoverOnline && resolvedWebsiteUrl) {
    seoAuditResult = await auditWebPresence(store, {
      workspaceId: input.workspaceId,
      businessId: resolvedBusinessId,
      actor,
      url: resolvedWebsiteUrl,
      googleBusinessProfileUrl: resolvedGbpUrl,
      checkLlmsTxt: true,
      fetchImpl: fetchFn,
    });
    if (seoAuditResult.status === "invalid_input") {
      websiteAccessStatus = "invalid_url";
    } else if (seoAuditResult.status === "blocked_by_waf") {
      websiteAccessStatus = "blocked_by_waf";
    } else if (seoAuditResult.status === "provider_unavailable") {
      websiteAccessStatus = "unavailable";
    } else {
      websiteAccessStatus = "accessible";
      seoSummary = {
        score: seoAuditResult.score,
        indexable: seoAuditResult.indexable,
        top_recommendations: seoAuditResult.recommendations.slice(0, 4).map((r) => r.message),
      };
      try {
        const htmlRes = await safeFetchPublicUrl(
          resolvedWebsiteUrl,
          { method: "GET", signal: AbortSignal.timeout(8000) },
          fetchFn
        );
        if (htmlRes.ok) {
          const html = await htmlRes.text();
          const signals = extractWebBrandSignals(html, resolvedWebsiteUrl);
          const links = extractContactAndSocialUrls(html);
          extractedIdentity = {
            page_title: links.title,
            meta_description: links.metaDescription,
            h1_headline: links.h1,
            whatsapp_links_found: links.whatsappLinks,
            social_links_found: links.socialLinks,
            detected_fonts: signals.detected_fonts.map((f) => sanitizeUntrustedText(f)),
            detected_hexes: signals.detected_css_hexes,
          };
          antiSlopSummary = auditAntiAiSlopWeb(html);
        }
      } catch {
        // Already captured status gracefully in seoAuditResult
      }
    }
  }

  let publicWebMention: WebDiscoveryReport["public_web_mention"] = null;
  if (discoverOnline && resolvedName) {
    const query = [resolvedName, resolvedNiche, resolvedCountry]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(" ");
    publicWebMention = await queryDuckDuckGoInstant(fetchFn, query);
  }

  // Country tax & law preview (no extra HTTP needed when catalog exists)
  let taxPreview: BusinessKickoffResult["tax_and_legal_preview"] = null;
  if (resolvedCountry && COUNTRY_MARKET_SOURCES[resolvedCountry]) {
    const legal = await lookupCountryTaxAndLaws(null, {
      workspaceId: input.workspaceId,
      businessId: resolvedBusinessId,
      actor,
      country: resolvedCountry,
      businessNiche: resolvedNiche ?? "negocio general",
      fetchLive: false,
    });
    taxPreview = {
      country_code: resolvedCountry,
      country_name: legal.country_name,
      primary_tax_portals: legal.tax_and_legal_portals.slice(0, 3).map((p) => ({
        name: p.name,
        domain: p.domain,
        url: p.url,
      })),
      niche_checks: legal.niche_specific_checks,
    };
  }

  // Optional onboarding persistence (strictly preserving missing fields as null, G04)
  const resolvedPrice =
    input.offer?.priceAmountMinor !== undefined
      ? input.offer.priceAmountMinor
      : primaryOffer?.price_basis?.amount_minor ?? null;
  const resolvedCost =
    input.offer?.variableCostAmountMinor !== undefined
      ? input.offer.variableCostAmountMinor
      : primaryOffer?.variable_cost_basis?.amount_minor ?? null;
  const resolvedAudience =
    input.offer?.audience?.trim() || primaryOffer?.audience || "por_definir_en_entrevista";
  const resolvedProblem =
    input.offer?.problem?.trim() || primaryOffer?.problem || "por_definir_en_entrevista";
  const resolvedDeliverable =
    input.offer?.deliverable?.trim() || primaryOffer?.deliverable || "por_definir_en_entrevista";
  const resolvedCurrency =
    input.reportingCurrency?.trim() ||
    existingBiz?.reporting_currency ||
    (resolvedCountry ? COUNTRY_MARKET_SOURCES[resolvedCountry].currency : "USD");
  const resolvedTimezone =
    input.timezone?.trim() ||
    existingBiz?.timezone ||
    (resolvedCountry ? COUNTRY_MARKET_SOURCES[resolvedCountry].timezone : "UTC");
  const resolvedPalette =
    input.paletteHexes && input.paletteHexes.length > 0
      ? input.paletteHexes
      : extractedIdentity?.detected_hexes.slice(0, 4) ?? [];

  let persistedOnboarding: OnboardingResult | null = null;
  if ((input.persistProfile ?? true) && resolvedBusinessId && resolvedName) {
    persistedOnboarding = onboardBusiness(store, {
      workspaceId: input.workspaceId,
      businessId: resolvedBusinessId,
      actor,
      name: resolvedName,
      sector: resolvedNiche ?? "por_definir",
      country: resolvedCountry ?? existingBiz?.country ?? "por_definir",
      timezone: resolvedTimezone,
      reportingCurrency: resolvedCurrency,
      commercialOwner:
        input.commercialOwner?.trim() || existingBiz?.commercial_owner || "owner:pendiente",
      weeklyLeadsCapacity:
        input.weeklyLeadsCapacity !== undefined
          ? input.weeklyLeadsCapacity
          : asNumberOrNull(existingBiz?.capacity.weekly_leads_max),
      responseSlaMinutes:
        input.responseSlaMinutes !== undefined
          ? input.responseSlaMinutes
          : asNumberOrNull(existingBiz?.capacity.response_sla_minutes),
      paymentMethods:
        input.paymentMethods && input.paymentMethods.length > 0
          ? input.paymentMethods
          : asStringArray(existingBiz?.capacity.payment_methods),
      objectives:
        input.objectives && input.objectives.length > 0
          ? input.objectives
          : existingBiz?.objectives ?? ["captacion_verificable"],
      typicalSalesCycleDays:
        input.typicalSalesCycleDays !== undefined
          ? input.typicalSalesCycleDays
          : asNumberOrNull(existingBiz?.sales_cycle.typical_days),
      websiteUrl: resolvedWebsiteUrl,
      googleBusinessProfileUrl: resolvedGbpUrl,
      brandTone: input.brandTone?.trim() || "por_definir_en_entrevista",
      palette: resolvedPalette,
      offer: {
        audience: resolvedAudience,
        problem: resolvedProblem,
        deliverable: resolvedDeliverable,
        priceAmountMinor: resolvedPrice,
        variableCostAmountMinor: resolvedCost,
      },
    });
  }

  // Dynamic Question Engine (never asks what is already answered)
  const questions: KickoffQuestion[] = [];
  if (!resolvedBusinessId || !resolvedName) {
    questions.push({
      priority: "high",
      category: "identity",
      field_key: "business_id_and_name",
      question: "¿Cuál es el nombre exacto de tu negocio/marca y qué identificador (`business_id`, ej. `biz_clinica_cr`) quieres usar para aislar sus datos?",
      unlocks_tools: ["business_onboard", "crm_get_summary"],
    });
  }
  if (!resolvedNiche) {
    questions.push({
      priority: "high",
      category: "identity",
      field_key: "niche",
      question: "¿A qué nicho o industria específica te dedicas (ej. clínica dental, cafetería de especialidad, taller automotriz, SaaS B2B)?",
      unlocks_tools: ["market_country_tax_and_laws", "brand_research_visual_associations", "brand_identity_audit"],
    });
  }
  if (!resolvedCountry) {
    questions.push({
      priority: "high",
      category: "identity",
      field_key: "country_code",
      question: "¿En qué país opera principalmente tu negocio (`CR`, `MX`, `AR`, `PA`, `CO`, `CL`, `ES`, `US`) para revisar impuestos, medios de pago y noticias locales?",
      unlocks_tools: ["market_country_tax_and_laws", "market_country_news_intel", "business_zero_to_one_plan"],
    });
  }
  if (
    resolvedAudience === "por_definir_en_entrevista" ||
    resolvedProblem === "por_definir_en_entrevista" ||
    resolvedDeliverable === "por_definir_en_entrevista"
  ) {
    questions.push({
      priority: "high",
      category: "identity",
      field_key: "offer_value_proposition",
      question: "¿Quién es tu cliente ideal, qué problema urgente le resuelves y qué entregable concreto recibe cuando te paga?",
      unlocks_tools: ["niche_value_innovation", "funnel_design_client", "growth_build_strategy"],
    });
  }
  if (!resolvedWebsiteUrl) {
    questions.push({
      priority: "high",
      category: "web_and_social",
      field_key: "website_url",
      question: "¿Cuál es la URL de tu sitio web o landing actual (si ya tienes) para auditar SEO, AEO, ChatGPT/GEO y diseño Anti-AI-Slop en vivo?",
      unlocks_tools: ["seo_geo_audit", "brand_identity_audit"],
    });
  }
  if (!resolvedGbpUrl) {
    questions.push({
      priority: "medium",
      category: "web_and_social",
      field_key: "google_business_profile_url",
      question: "¿Tienes enlace de tu ficha en Google Maps (Google Business Profile) o todavía falta crearla/conectarle UTMs?",
      unlocks_tools: ["seo_geo_audit", "funnel_audit_and_board"],
    });
  }
  const hasSocialInput = Boolean(
    input.socialHandles?.instagram ||
      input.socialHandles?.tiktok ||
      input.socialHandles?.facebook ||
      input.socialHandles?.linkedin ||
      (extractedIdentity?.social_links_found.length ?? 0) > 0
  );
  if (!hasSocialInput) {
    questions.push({
      priority: "medium",
      category: "web_and_social",
      field_key: "social_handles_and_competitors",
      question: "¿Cuáles son tus usuarios de Instagram / TikTok / LinkedIn y 2 o 3 competidores directos que debamos revisar en internet?",
      unlocks_tools: ["social_research_public", "brand_research_visual_associations"],
    });
  }
  if (resolvedPrice === null || resolvedCost === null) {
    questions.push({
      priority: "high",
      category: "economics",
      field_key: "price_and_variable_cost",
      question: "¿Cuál es el precio neto de tu oferta principal y cuánto te cuesta producir/entregar cada venta (para calcular margen real y no quemar dinero en anuncios)?",
      unlocks_tools: ["business_zero_to_one_plan", "growth_build_strategy", "metrics_evaluate_economics"],
    });
  }
  const resolvedSla =
    input.responseSlaMinutes ?? asNumberOrNull(existingBiz?.capacity.response_sla_minutes);
  const resolvedCap =
    input.weeklyLeadsCapacity ?? asNumberOrNull(existingBiz?.capacity.weekly_leads_max);
  const resolvedPayments =
    input.paymentMethods && input.paymentMethods.length > 0
      ? input.paymentMethods
      : asStringArray(existingBiz?.capacity.payment_methods);
  if (resolvedSla === null || resolvedCap === null || resolvedPayments.length === 0) {
    questions.push({
      priority: "medium",
      category: "economics",
      field_key: "capacity_sla_and_payments",
      question: "¿Cuántos contactos a la semana puedes atender sin saturarte, en cuántos minutos respondes WhatsApp y qué medios de pago locales aceptas (ej. SINPE Móvil, transferencia, cuotas)?",
      unlocks_tools: ["crm_intake_lead", "sales_diagnose_closing", "talent_search_jobs_and_profiles"],
    });
  }
  if (resolvedPalette.length === 0) {
    questions.push({
      priority: "low",
      category: "branding_and_trust",
      field_key: "brand_palette_and_logo",
      question: "¿Ya tienes logo en SVG y paleta de colores (#hex), o quieres que investiguemos referencias visuales y símbolos de memoria colectiva para tu nicho?",
      unlocks_tools: ["brand_research_visual_associations", "brand_identity_audit"],
    });
  }

  const stageDiagnosis = diagnoseBusinessStageAndRouting(store, {
    workspaceId: input.workspaceId,
    businessId: resolvedBusinessId,
    businessName: resolvedName ?? undefined,
    niche: resolvedNiche ?? undefined,
    countryCode: resolvedCountry ?? undefined,
    currency: resolvedCurrency,
    hasBrandAndWeb: Boolean(
      resolvedWebsiteUrl && websiteAccessStatus === "accessible" && (seoSummary?.score ?? 0) >= 60
    ),
  });

  const checkEnv = (key: string) =>
    Boolean(process.env[key]?.trim()) ? "configured" : "auth_required";

  return {
    status: questions.some((q) => q.priority === "high")
      ? "needs_business_answers"
      : "ready_for_execution",
    business_id: resolvedBusinessId,
    business_name: resolvedName,
    project_manifest_hints: manifestHints,
    web_discovery: {
      website_audited_url: resolvedWebsiteUrl,
      website_access_status: websiteAccessStatus,
      website_identity_extracted: extractedIdentity,
      seo_geo_summary: seoSummary,
      anti_slop_summary: antiSlopSummary,
      public_web_mention: publicWebMention,
    },
    tax_and_legal_preview: taxPreview,
    persisted_onboarding: persistedOnboarding,
    interview_questions: questions,
    stage_diagnosis: stageDiagnosis,
    system_readiness_matrix: {
      core_local_and_open_web: [
        {
          module: "CRM Nativo SQLite + Aislamiento G01 + Idempotencia AT08/O26",
          status: "ready",
          notes: "Fuente de verdad local operativa sin dependencias externas.",
        },
        {
          module: "Economía Verificable (ET01..ET06) + Calculadora 0->1 + Closing",
          status: "ready",
          notes: "Bloquea métricas sin costos reales y calcula CAC máximo de equilibrio.",
        },
        {
          module: "Web & SEO/AEO/GEO/Anti-AI-Slop Auditor",
          status: "ready",
          notes: "Inspección HTTP SSRF-safe + anti-redirección sobre URLs públicas.",
        },
        {
          module: "Branding Semiótico & Búsqueda de Imágenes (Openverse + Wikimedia + Datamuse)",
          status: "ready",
          notes: "Sin llave requerida; respeta G02/G04/G12.",
        },
        {
          module: "Inteligencia País, Impuestos/Leyes (TRIBU-CR/SAT/ARCA/etc.) y Bolsas de Talento",
          status: "ready",
          notes: "Catalogación oficial + Google News RSS + Remotive/Arbeitnow/Greenhouse/Lever.",
        },
      ],
      external_tokens_status: [
        {
          env_var: "APIFY_TOKEN",
          status: checkEnv("APIFY_TOKEN"),
          unlocks: "Scraping real de perfiles IG/TikTok/Meta Ad Library y perfiles LinkedIn/Indeed.",
        },
        {
          env_var: "META_SYSTEM_USER_TOKEN",
          status: checkEnv("META_SYSTEM_USER_TOKEN"),
          unlocks: "Lectura real de métricas e insights en Meta Ads (P2).",
        },
        {
          env_var: "ELEVENLABS_API_KEY",
          status: checkEnv("ELEVENLABS_API_KEY"),
          unlocks: "Síntesis de voz comercial verificada para HyperFrames.",
        },
        {
          env_var: "HUBSPOT_ACCESS_TOKEN",
          status: checkEnv("HUBSPOT_ACCESS_TOKEN"),
          unlocks: "Sincronización opcional hacia HubSpot CRM v3.",
        },
      ],
    },
  };
}
