import crypto from "node:crypto";
import { KnowledgeSource, SourceFragment, nowUtc } from "../contracts/index.js";
import { sanitizeUntrustedText } from "../connectors/apify/research.js";
import { MarketingStore } from "../workflows/store.js";

export interface CustomerReviewEntryInput {
  reviewId: string;
  source: "google_maps" | "whatsapp_chat" | "support_ticket" | "survey";
  rating?: number | null;
  text: string;
}

export interface ReviewAndChurnMiningInput {
  workspaceId: string;
  businessId: string;
  actor?: string;
  reviews: CustomerReviewEntryInput[];
}

export interface AndromedaAngleDraft {
  concept_id: string;
  angle_theme: "hidden_fee_anxiety" | "speed_and_reliability" | "quality_proof" | "ease_of_process";
  verbatim_customer_phrase_sanitized: string;
  ad_hook_draft: string;
  landing_h1_match: string;
}

export interface ReviewAndChurnMiningResult {
  status: "ok" | "invalid_input";
  business_id: string;
  total_reviews_analyzed: number;
  average_rating: number | null;
  negative_or_churn_signals_count: number;
  top_churn_drivers: Array<{ driver: string; mentions: number }>;
  churn_risk_level: "high" | "moderate" | "low" | "unknown";
  andromeda_diverse_angles: AndromedaAngleDraft[];
  odi_outcome_candidates: string[];
  persisted_source_id: string | null;
}

const CHURN_DRIVERS: Array<{
  key: string;
  label: string;
  regex: RegExp;
  theme: AndromedaAngleDraft["angle_theme"];
  hook: string;
  h1: string;
}> = [
  {
    key: "slow_response",
    label: "Demora en responder / falta de seguimiento",
    regex: /\b(tard[ao]n|lento|no contest|visto|esperando|demora|never replied|slow)\b/i,
    theme: "speed_and_reliability",
    hook: "¿Cansado de escribir y que te dejen en visto 2 días para darte una cotización?",
    h1: "Cotización clara hoy mismo por WhatsApp en menos de 5 minutos",
  },
  {
    key: "hidden_costs",
    label: "Precios opacos o cobros sorpresa",
    regex: /\b(caro|sorpresa|oculto|cobro extra|no dicen precio|inbox|hidden fee|expensive)\b/i,
    theme: "hidden_fee_anxiety",
    hook: "Antes de contratar cualquier servicio, exige ver el presupuesto cerrado por escrito.",
    h1: "Precios netos y alcance cerrado por escrito antes de pagar",
  },
  {
    key: "unclear_process",
    label: "Proceso confuso o incumplimiento de horario",
    regex: /\b(confus|desorden|no lleg|cancel|retras|no cumpli|late|missed)\b/i,
    theme: "ease_of_process",
    hook: "Así se ve un servicio que llega puntual y te confirma todo en 2 pasos claros.",
    h1: "Agenda confirmada con recordatorios claros y cumplimiento puntual",
  },
  {
    key: "trust_and_quality",
    label: "Valoración real de calidad y trato humano",
    regex: /\b(excelente|recomiendo|puntual|claro|limpio|profesional|confianza|great|clean)\b/i,
    theme: "quality_proof",
    hook: "Lo que nuestros clientes ya comprobaron en atención real sin letras pequeñas.",
    h1: "Atención verificada por clientes reales en tu zona",
  },
];

/**
 * Mines real customer reviews & support verbatim (G12-sanitized) to extract churn drivers,
 * ODI desired outcome candidates, and conceptually distinct Meta Andromeda ad angles
 * with matching Landing H1 (MC-114, never fabricating reviews or ratings G02/G04).
 */
export function mineReviewsAndChurnSignals(
  store: MarketingStore,
  input: ReviewAndChurnMiningInput
): ReviewAndChurnMiningResult {
  if (input.reviews.length === 0) {
    return {
      status: "invalid_input",
      business_id: input.businessId,
      total_reviews_analyzed: 0,
      average_rating: null,
      negative_or_churn_signals_count: 0,
      top_churn_drivers: [],
      churn_risk_level: "unknown",
      andromeda_diverse_angles: [],
      odi_outcome_candidates: [],
      persisted_source_id: null,
    };
  }

  const ratings = input.reviews
    .map((r) => r.rating)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const avgRating =
    ratings.length > 0
      ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2))
      : null;

  const counts = new Map<string, number>();
  const anglesMap = new Map<string, AndromedaAngleDraft>();
  const odiSet = new Set<string>();
  let negativeCount = 0;

  for (const rev of input.reviews) {
    const cleanText = rev.text.trim();
    const isNegative =
      (typeof rev.rating === "number" && rev.rating <= 3) ||
      /\b(mal|p[eé]simo|tard|oculto|nunca|no recomiendo|problema|queja|late|bad)\b/i.test(
        cleanText
      );
    if (isNegative) negativeCount += 1;

    for (const driver of CHURN_DRIVERS) {
      if (!driver.regex.test(cleanText)) continue;
      counts.set(driver.label, (counts.get(driver.label) ?? 0) + 1);
      if (driver.key !== "trust_and_quality") {
        odiSet.add(`Minimizar la probabilidad de: ${driver.label}`);
      }
      if (!anglesMap.has(driver.theme)) {
        anglesMap.set(driver.theme, {
          concept_id: `andromeda_${driver.key}`,
          angle_theme: driver.theme,
          verbatim_customer_phrase_sanitized: sanitizeUntrustedText(cleanText.slice(0, 180)),
          ad_hook_draft: driver.hook,
          landing_h1_match: driver.h1,
        });
      }
    }
  }

  const topDrivers = [...counts.entries()]
    .map(([driver, mentions]) => ({ driver, mentions }))
    .sort((a, b) => b.mentions - a.mentions);

  const negRatio = negativeCount / input.reviews.length;
  const risk: ReviewAndChurnMiningResult["churn_risk_level"] =
    negRatio >= 0.35 ? "high" : negRatio >= 0.15 ? "moderate" : "low";

  const snapshot = JSON.stringify({
    business_id: input.businessId,
    count: input.reviews.length,
    avg_rating: avgRating,
    top_drivers: topDrivers,
    angles: [...anglesMap.values()],
  });
  const hash = `sha256:${crypto.createHash("sha256").update(snapshot).digest("hex")}`;
  const existing = store.findKnowledgeSourceByHash(
    input.workspaceId,
    input.businessId,
    hash
  );
  let srcId: string | null = existing?.id ? String(existing.id) : null;

  if (!srcId) {
    const ts = nowUtc();
    const actor = input.actor ?? "agent:reviews_miner";
    const src = store.saveEntity<KnowledgeSource>(
      input.workspaceId,
      input.businessId,
      "O07_KnowledgeSource",
      {
        id: `src_${crypto.randomUUID().slice(0, 12)}`,
        workspace_id: input.workspaceId,
        schema_version: "1.0",
        created_at: ts,
        updated_at: ts,
        created_by: actor,
        business_id: input.businessId,
        scope: "business_private",
        kind: "customer_reviews_mining",
        title: `Customer Reviews & Churn Analysis (${input.reviews.length} reviews)`,
        author: actor,
        original_uri: `zokral://reviews/${input.businessId}/${hash.slice(7, 15)}`,
        received_at: ts,
        published_at: null,
        content_hash: hash,
        language: "es",
        access_status: "accessible",
        usage_scope: "andromeda_and_retention",
        raw_asset_id: null,
      }
    );
    store.saveEntity<SourceFragment>(
      input.workspaceId,
      input.businessId,
      "O08_SourceFragment",
      {
        id: `frag_${crypto.randomUUID().slice(0, 12)}`,
        workspace_id: input.workspaceId,
        schema_version: "1.0",
        created_at: ts,
        updated_at: ts,
        created_by: actor,
        business_id: input.businessId,
        source_id: src.id,
        locator: "reviews_cluster",
        original_text_or_asset: sanitizeUntrustedText(snapshot),
        extraction_method: "zokral_voc_churn_clustering",
        modality: "text",
        coverage: "customer_verbatim_and_ratings",
        limitations: ["angles_require_live_cpql_and_conversion_validation"],
      }
    );
    srcId = String(src.id);
  }

  return {
    status: "ok",
    business_id: input.businessId,
    total_reviews_analyzed: input.reviews.length,
    average_rating: avgRating,
    negative_or_churn_signals_count: negativeCount,
    top_churn_drivers: topDrivers,
    churn_risk_level: risk,
    andromeda_diverse_angles: [...anglesMap.values()],
    odi_outcome_candidates: [...odiSet],
    persisted_source_id: srcId,
  };
}

export type EmployeeRoleTemplate =
  | "sales_closer"
  | "whatsapp_agent"
  | "operations_delivery"
  | "marketing_operator";

export interface EmployeeOnboardingSopResult {
  business_id: string;
  role: EmployeeRoleTemplate;
  day_1_access_and_guardrails: string[];
  week_1_work_sample_gate: string;
  daily_kpis: string[];
  day_30_certification_criteria: string[];
}

/**
 * Builds a structured 30-day employee onboarding playbook and work-sample SOP aligned with
 * Zokral guardrails (G01 isolation, Speed-to-Lead <= 5 min, AT18 verified receipts).
 */
export function buildEmployeeOnboardingSop(input: {
  businessId: string;
  role: EmployeeRoleTemplate;
  responseSlaMinutes?: number | null;
}): EmployeeOnboardingSopResult {
  const sla = input.responseSlaMinutes ?? 5;
  const commonGuardrails = [
    `Acceso estrictamente limitado a business_id='${input.businessId}' (regla G01, cero cruce de clientes).`,
    "Prohibido prometer resultados mágicos o descuentos no autorizados por escrito.",
  ];

  if (input.role === "whatsapp_agent" || input.role === "sales_closer") {
    return {
      business_id: input.businessId,
      role: input.role,
      day_1_access_and_guardrails: [
        ...commonGuardrails,
        "Nunca responder 'precio por inbox': usar precios reales o cotización Good-Better-Best (`quote_create_interactive`).",
        "Nunca marcar venta ganada sin comprobante verificable (SINPE/transferencia/pasarela/factura `AT18`).",
      ],
      week_1_work_sample_gate:
        "Simulación en vivo de 5 chats/llamadas reales: diagnosticar dolor en 2 preguntas, enviar cotización clara y rescatar 1 cotización fría sin presión.",
      daily_kpis: [
        `Speed-to-Lead mediano <= ${sla} minutos.`,
        "0 leads en estado 'received' al cierre de turno.",
        "100% de cobros cerrados con `external_sale_key` único.",
      ],
      day_30_certification_criteria: [
        "Cumplir SLA >= 90% de los días del mes.",
        "Cero ventas registradas sin respaldo comprobable.",
      ],
    };
  }

  if (input.role === "marketing_operator") {
    return {
      business_id: input.businessId,
      role: input.role,
      day_1_access_and_guardrails: [
        ...commonGuardrails,
        "Todo anuncio en video cumple movimiento desde segundo 0–1 (WeakHookError) y zona segura 9:16.",
        "Toda campaña nueva se crea únicamente en PAUSED con Cascade Preview aprobado (`G09`).",
      ],
      week_1_work_sample_gate:
        "Extraer 3 ángulos distintos desde reseñas reales (`mineReviewsAndChurnSignals`) y armar 1 kit creativo verificable sin AI slop.",
      daily_kpis: [
        "Revisión de CPQL y contribución tras adquisición (`ET01`), nunca optimizar solo por likes.",
        "Message Match entre hook del anuncio y H1 de landing.",
      ],
      day_30_certification_criteria: [
        "Al menos 3 conceptos conceptualmente distintos probados sin colapsar en mismo Entity ID.",
      ],
    };
  }

  return {
    business_id: input.businessId,
    role: input.role,
    day_1_access_and_guardrails: [
      ...commonGuardrails,
      "Confirmar cita/entrega 24h y 2h antes (`appointments_guard_no_shows`).",
    ],
    week_1_work_sample_gate:
      "Completar 3 entregas/citas siguiendo checklist de calidad y pedir reseña honesta en Google Maps tras entrega.",
    daily_kpis: [
      "Tasa de no-show o retraso < 5%.",
      "Documentar costos variables reales por orden para no erosionar margen.",
    ],
    day_30_certification_criteria: [
      "Entrega consistente en tiempo y margen dentro del presupuesto.",
    ],
  };
}
