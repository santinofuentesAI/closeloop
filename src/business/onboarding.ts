import crypto from "node:crypto";
import {
  Business,
  BrandProfile,
  Offer,
  nowUtc,
} from "../contracts/index.js";
import {
  COUNTRY_MARKET_SOURCES,
  SupportedCountryCode,
} from "../market/country-intelligence.js";
import { MarketingStore } from "../workflows/store.js";

export interface OnboardingInput {
  workspaceId: string;
  businessId: string;
  actor: string;
  name: string;
  sector: string;
  country: string;
  timezone: string;
  reportingCurrency: string;
  commercialOwner: string;
  weeklyLeadsCapacity: number | null;
  responseSlaMinutes: number | null;
  paymentMethods: string[];
  objectives: string[];
  typicalSalesCycleDays: number | null;
  websiteUrl?: string | null;
  googleBusinessProfileUrl?: string | null;
  brandTone: string;
  palette: string[];
  offer: {
    audience: string;
    problem: string;
    deliverable: string;
    priceAmountMinor: number | null;
    variableCostAmountMinor: number | null;
    missingPriceReason?: string;
    missingCostReason?: string;
  };
}

export interface OnboardingResult {
  business: Business;
  brandProfile: BrandProfile;
  offer: Offer;
  readyForPaidScale: boolean;
  diagnosticQuestions: string[];
  countryMarketHint: {
    country_name: string;
    recommended_payment_methods: string[];
    local_trust_notes: string[];
    recommended_business_media: string[];
  } | null;
  recommendedNextMcpTools: string[];
}

/**
 * Adapts the platform for a newly installed business without inventing missing economic data (G04).
 */
export function onboardBusiness(
  store: MarketingStore,
  input: OnboardingInput
): OnboardingResult {
  const ts = nowUtc();
  const missingFields: string[] = [];
  const economicMissingFields: string[] = [];
  const questions: string[] = [];

  if (input.weeklyLeadsCapacity === null) {
    missingFields.push("business.capacity.weekly_leads_max");
    economicMissingFields.push("business.capacity.weekly_leads_max");
    questions.push("¿Cuántos contactos semanales puede atender efectivamente el equipo comercial?");
  }
  if (input.responseSlaMinutes === null) {
    missingFields.push("business.capacity.response_sla_minutes");
    economicMissingFields.push("business.capacity.response_sla_minutes");
    questions.push("¿Cuál es el tiempo máximo realista de primera respuesta?");
  }
  if (input.paymentMethods.length === 0) {
    missingFields.push("business.capacity.payment_methods");
    economicMissingFields.push("business.capacity.payment_methods");
    questions.push("¿Qué medios de pago locales acepta (p. ej. SINPE Móvil, cuotas/tasa cero, Yappy, MSI)?");
  }
  if (input.typicalSalesCycleDays === null) {
    missingFields.push("business.sales_cycle.typical_days");
    economicMissingFields.push("business.sales_cycle.typical_days");
    questions.push("¿Cuántos días tarda típicamente una venta desde el primer contacto?");
  }
  if (input.offer.priceAmountMinor === null) {
    missingFields.push("offer.price_basis");
    economicMissingFields.push("offer.price_basis");
    questions.push(
      `¿Cuál es el precio neto o método de cotización? (Faltante actual: ${input.offer.missingPriceReason ?? "no_declarado"})`
    );
  }
  if (input.offer.variableCostAmountMinor === null) {
    missingFields.push("offer.variable_cost_basis");
    economicMissingFields.push("offer.variable_cost_basis");
    questions.push(
      `¿Cuál es el costo variable por venta para calcular contribución? (Faltante actual: ${input.offer.missingCostReason ?? "no_declarado"})`
    );
  }

  const websiteUrl = input.websiteUrl?.trim() ? input.websiteUrl.trim() : null;
  const gbpUrl = input.googleBusinessProfileUrl?.trim()
    ? input.googleBusinessProfileUrl.trim()
    : null;
  if (!websiteUrl) {
    missingFields.push("business.digital_presence.website_url");
    questions.push("¿Cuál es la URL de su sitio web o landing principal para auditar SEO/AEO/GEO (ChatGPT, Google, Perplexity)?");
  }
  if (!gbpUrl) {
    missingFields.push("business.digital_presence.google_business_profile_url");
    questions.push("¿Tiene ficha en Google Business Profile (Google Maps) y enlace con UTMs hacia su canal de ventas?");
  }

  const business = store.saveEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    {
      id: input.businessId,
      workspace_id: input.workspaceId,
      schema_version: "1.0",
      created_at: ts,
      updated_at: ts,
      created_by: input.actor,
      business_id: input.businessId,
      name: input.name,
      sector: input.sector,
      country: input.country,
      timezone: input.timezone,
      reporting_currency: input.reportingCurrency,
      commercial_owner: input.commercialOwner,
      capacity: {
        weekly_leads_max: input.weeklyLeadsCapacity,
        response_sla_minutes: input.responseSlaMinutes,
        payment_methods: input.paymentMethods,
      },
      objectives: input.objectives,
      sales_cycle: {
        typical_days: input.typicalSalesCycleDays,
      },
      digital_presence: {
        website_url: websiteUrl,
        google_business_profile_url: gbpUrl,
      },
      missing_fields: missingFields,
    }
  );

  const brandId = `brand_${input.businessId}_v1`;
  const brandProfile = store.saveEntity<BrandProfile>(
    input.workspaceId,
    input.businessId,
    "O02_BrandProfile",
    {
      id: brandId,
      workspace_id: input.workspaceId,
      schema_version: "1.0",
      created_at: ts,
      updated_at: ts,
      created_by: input.actor,
      business_id: input.businessId,
      version: 1,
      logo_asset_ids: [],
      palette: input.palette,
      tone: input.brandTone,
      approved_claim_ids: [],
      examples: [],
      approval_status: "draft",
    }
  );

  const offerId = `offer_${input.businessId}_${crypto.randomUUID().slice(0, 8)}`;
  const offer = store.saveEntity<Offer>(
    input.workspaceId,
    input.businessId,
    "O03_Offer",
    {
      id: offerId,
      workspace_id: input.workspaceId,
      schema_version: "1.0",
      created_at: ts,
      updated_at: ts,
      created_by: input.actor,
      business_id: input.businessId,
      audience: input.offer.audience,
      problem: input.offer.problem,
      deliverable: input.offer.deliverable,
      price_basis:
        input.offer.priceAmountMinor !== null
          ? {
              amount_minor: input.offer.priceAmountMinor,
              currency: input.reportingCurrency,
              scale: 2,
            }
          : null,
      variable_cost_basis:
        input.offer.variableCostAmountMinor !== null
          ? {
              amount_minor: input.offer.variableCostAmountMinor,
              currency: input.reportingCurrency,
              scale: 2,
            }
          : null,
      eligibility: [],
      proof_ids: [],
      availability: "pending_confirmation",
      approval_status: "draft",
    }
  );

  const countryUpper = input.country.trim().toUpperCase() as SupportedCountryCode;
  const matchedCountry = COUNTRY_MARKET_SOURCES[countryUpper] ?? null;

  const recommendedNextMcpTools: string[] = [];
  if (!websiteUrl || !gbpUrl) {
    recommendedNextMcpTools.push("seo_geo_audit");
  }
  recommendedNextMcpTools.push("brand_identity_audit", "funnel_design_client");
  if (economicMissingFields.length === 0) {
    recommendedNextMcpTools.push("growth_build_strategy", "niche_value_innovation");
  } else {
    recommendedNextMcpTools.push("business_zero_to_one_plan");
  }

  return {
    business,
    brandProfile,
    offer,
    readyForPaidScale: economicMissingFields.length === 0,
    diagnosticQuestions: questions,
    countryMarketHint: matchedCountry
      ? {
          country_name: matchedCountry.country_name,
          recommended_payment_methods: matchedCountry.local_payment_methods,
          local_trust_notes: matchedCountry.local_trust_and_compliance_notes,
          recommended_business_media: matchedCountry.recommended_business_media.map((m) => m.name),
        }
      : null,
    recommendedNextMcpTools,
  };
}
