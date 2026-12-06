import {
  Business,
  BrandProfile,
  Lead,
  LeadEvent,
  Offer,
  RatioResult,
  Sale,
  computeRatio,
  nowUtc,
} from "../contracts/index.js";
import { MarketingStore } from "../workflows/store.js";

export type DemandProfile =
  | "urgent_existing_demand"
  | "considered_high_ticket"
  | "visual_impulse_discovery"
  | "local_recurring_service";

export interface DiagnoseClosingInput {
  workspaceId: string;
  businessId: string;
  nowIso?: string;
  staleQuoteHours?: number;
  staleReceivedMinutes?: number;
}

export interface StaleLeadAction {
  lead_id: string;
  current_status: Lead["qualification_status"];
  priority: "critical" | "high" | "medium";
  hours_since_last_activity: number;
  recommended_action: string;
}

export interface ClosingRecommendation {
  severity: "critical" | "high" | "medium" | "info";
  code: string;
  message: string;
}

export interface ClosingPipelineDiagnosis {
  business_id: string;
  evaluated_at: string;
  valid_unique_leads: number;
  verified_sales_count: number;
  stage_counts: {
    received_only: number;
    contact_attempted: number;
    contacted_or_further: number;
    qualified_or_further: number;
    quoted_or_further: number;
    won: number;
    lost: number;
    unreachable_or_disqualified: number;
  };
  funnel_rates: {
    contact_rate: RatioResult;
    qualification_rate: RatioResult;
    quote_to_close_rate: RatioResult;
    overall_lead_to_win_rate: RatioResult;
  };
  speed_to_lead: {
    measured_leads_count: number;
    configured_sla_minutes: number | null;
    median_first_response_minutes: number | null;
    p90_first_response_minutes: number | null;
    pct_within_5_minutes: number | null;
    pct_within_configured_sla: number | null;
    missing_reason: string;
  };
  primary_bottleneck: string;
  stale_leads: StaleLeadAction[];
  recommendations: ClosingRecommendation[];
  daily_rescue_script_prompts?: Array<{
    target_stage: string;
    channel: string;
    template_without_pressure: string;
  }>;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return Math.round((sorted[idx] ?? 0) * 100) / 100;
}

function median(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return round2(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
  }
  return round2(sorted[mid] ?? 0);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const CONTACTED_OR_FURTHER = new Set<Lead["qualification_status"]>([
  "contacted",
  "qualified",
  "quoted",
  "won",
  "lost",
  "pending_customer",
]);

const QUALIFIED_OR_FURTHER = new Set<Lead["qualification_status"]>([
  "qualified",
  "quoted",
  "won",
  "lost",
]);

const QUOTED_OR_FURTHER = new Set<Lead["qualification_status"]>([
  "quoted",
  "won",
]);

/**
 * Diagnoses real CRM closing performance (Speed-to-Lead, funnel conversion per stage,
 * stale quotes needing multi-touch follow-up, and main bottlenecks) strictly isolated by business_id.
 */
export function diagnoseClosingPipeline(
  store: MarketingStore,
  input: DiagnoseClosingInput
): ClosingPipelineDiagnosis {
  const evaluatedAt = input.nowIso ?? nowUtc();
  const nowMs = Date.parse(evaluatedAt);
  const staleQuoteHours = input.staleQuoteHours ?? 48;

  const business = store.getEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    input.businessId
  );
  const configuredSla =
    typeof business?.capacity?.response_sla_minutes === "number"
      ? business.capacity.response_sla_minutes
      : null;
  const staleReceivedMinutes =
    input.staleReceivedMinutes ??
    (configuredSla !== null && configuredSla > 0 ? configuredSla : 15);

  const rawLeads = store.listEntities<Lead>(input.workspaceId, input.businessId, "O24_Lead");
  const allEvents = store.listEntities<LeadEvent>(
    input.workspaceId,
    input.businessId,
    "O25_LeadEvent"
  );
  const rawSales = store.listEntities<Sale>(input.workspaceId, input.businessId, "O26_Sale");

  const validLeads = rawLeads.filter(
    (l) => l.dedup_status !== "test_lead" && l.dedup_status !== "merged_duplicate"
  );
  const realSales = rawSales.filter((s) => s.confirmation_basis !== "synthetic_test_sale");

  const eventsByLead = new Map<string, LeadEvent[]>();
  for (const ev of allEvents) {
    const list = eventsByLead.get(ev.lead_id) ?? [];
    list.push(ev);
    eventsByLead.set(ev.lead_id, list);
  }
  for (const list of eventsByLead.values()) {
    list.sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at));
  }

  const saleLeadIds = new Set<string>();
  for (const sale of realSales) {
    for (const lid of sale.lead_ids) saleLeadIds.add(lid);
  }

  let receivedOnly = 0;
  let contactAttempted = 0;
  let contactedOrFurther = 0;
  let qualifiedOrFurther = 0;
  let quotedOrFurther = 0;
  let wonCount = 0;
  let lostCount = 0;
  let unreachableOrDisqualified = 0;

  const responseMinutes: number[] = [];
  const staleLeads: StaleLeadAction[] = [];

  for (const lead of validLeads) {
    const events = eventsByLead.get(lead.id) ?? [];
    const visitedStates = new Set<Lead["qualification_status"]>([lead.qualification_status]);
    for (const ev of events) {
      visitedStates.add(ev.new_state);
    }

    const isWon = lead.qualification_status === "won" || saleLeadIds.has(lead.id);
    if (lead.qualification_status === "received") receivedOnly += 1;
    if (lead.qualification_status === "contact_attempted") contactAttempted += 1;
    if (isWon) wonCount += 1;
    if (lead.qualification_status === "lost") lostCount += 1;
    if (
      lead.qualification_status === "unreachable" ||
      lead.qualification_status === "disqualified"
    ) {
      unreachableOrDisqualified += 1;
    }

    const reachedContacted =
      isWon || [...visitedStates].some((s) => CONTACTED_OR_FURTHER.has(s));
    const reachedQualified =
      isWon || [...visitedStates].some((s) => QUALIFIED_OR_FURTHER.has(s));
    const reachedQuoted =
      isWon || [...visitedStates].some((s) => QUOTED_OR_FURTHER.has(s));

    if (reachedContacted) contactedOrFurther += 1;
    if (reachedQualified) qualifiedOrFurther += 1;
    if (reachedQuoted) quotedOrFurther += 1;

    // Speed-to-Lead calculation
    const receivedMs = Date.parse(lead.received_at);
    const firstTouch = events.find(
      (ev) => ev.new_state !== "received" && Date.parse(ev.occurred_at) >= receivedMs
    );
    if (firstTouch && Number.isFinite(receivedMs)) {
      const diffMins = (Date.parse(firstTouch.occurred_at) - receivedMs) / 60000;
      if (diffMins >= 0 && Number.isFinite(diffMins)) {
        responseMinutes.push(diffMins);
      }
    }

    // Stale lead detection (skip leads already confirmed won via Sale)
    const lastEvent = events[events.length - 1];
    const lastActivityMs = lastEvent ? Date.parse(lastEvent.occurred_at) : receivedMs;
    const elapsedHours = Number.isFinite(lastActivityMs)
      ? Math.max(0, (nowMs - lastActivityMs) / 3600000)
      : 0;
    const elapsedMins = elapsedHours * 60;

    if (!isWon && lead.qualification_status === "received" && elapsedMins > staleReceivedMinutes) {
      staleLeads.push({
        lead_id: lead.id,
        current_status: lead.qualification_status,
        priority: "critical",
        hours_since_last_activity: round2(elapsedHours),
        recommended_action:
          "Responder de inmediato (meta <= 5 min Speed-to-Lead, MC-97) con saludo claro + 1 pregunta diagnóstica.",
      });
    } else if (!isWon && lead.qualification_status === "contact_attempted" && elapsedHours > 24) {
      staleLeads.push({
        lead_id: lead.id,
        current_status: lead.qualification_status,
        priority: "high",
        hours_since_last_activity: round2(elapsedHours),
        recommended_action:
          "Ejecutar siguiente toque de cadencia (6-8 intentos en horario distinto o canal alterno, MC-97).",
      });
    } else if (!isWon && lead.qualification_status === "qualified" && elapsedHours > 24) {
      staleLeads.push({
        lead_id: lead.id,
        current_status: lead.qualification_status,
        priority: "high",
        hours_since_last_activity: round2(elapsedHours),
        recommended_action:
          "Avanzar con preguntas SPIN de Implicación/Need-Payoff y presentar oferta Good-Better-Best (MC-96, MC-98).",
      });
    } else if (
      !isWon &&
      (lead.qualification_status === "quoted" ||
        lead.qualification_status === "pending_customer") &&
      elapsedHours > staleQuoteHours
    ) {
      staleLeads.push({
        lead_id: lead.id,
        current_status: lead.qualification_status,
        priority: "high",
        hours_since_last_activity: round2(elapsedHours),
        recommended_action:
          "Rescatar cotización con seguimiento de valor (caso real, alivio de pago o pregunta de cierre educado, CF-32).",
      });
    }
  }

  responseMinutes.sort((a, b) => a - b);
  const measuredCount = responseMinutes.length;
  const medianResp = measuredCount > 0 ? median(responseMinutes) : null;
  const p90Resp = measuredCount > 0 ? percentile(responseMinutes, 0.9) : null;
  const pctWithin5 =
    measuredCount > 0
      ? round2((responseMinutes.filter((m) => m <= 5).length / measuredCount) * 100)
      : null;
  const pctWithinSla =
    measuredCount > 0 && configuredSla !== null
      ? round2((responseMinutes.filter((m) => m <= configuredSla).length / measuredCount) * 100)
      : null;

  const speedMissingReason =
    measuredCount === 0
      ? "no_first_contact_events_recorded"
      : configuredSla === null
        ? "business_response_sla_minutes_not_configured"
        : "";

  const winLabel = "current_crm_snapshot";
  const contactRate = computeRatio(
    contactedOrFurther,
    validLeads.length,
    "valid_unique_leads",
    winLabel
  );
  const qualificationRate = computeRatio(
    qualifiedOrFurther,
    contactedOrFurther,
    "contacted_leads",
    winLabel
  );
  const quoteToCloseRate = computeRatio(
    wonCount,
    quotedOrFurther,
    "quoted_leads",
    winLabel
  );
  const overallWinRate = computeRatio(
    wonCount,
    validLeads.length,
    "valid_unique_leads",
    winLabel
  );

  // Determine bottlenecks and concrete recommendations
  const recommendations: ClosingRecommendation[] = [];
  let primaryBottleneck = "insufficient_data_collect_more_leads";

  if (validLeads.length === 0) {
    recommendations.push({
      severity: "info",
      code: "NO_REAL_LEADS_YET",
      message: "Aún no hay leads reales en el CRM para diagnosticar tasas de cierre (G04).",
    });
  } else {
    if (medianResp !== null && medianResp > 15) {
      primaryBottleneck = "slow_speed_to_lead";
      recommendations.push({
        severity: "critical",
        code: "SLOW_SPEED_TO_LEAD",
        message: `Mediana de primera respuesta de ${medianResp} min. Responder en <=5 min multiplica contacto y calificación (MIT/HBR, MC-97).`,
      });
    }

    if (
      contactRate.status === "computed" &&
      contactRate.ratio !== null &&
      contactRate.ratio < 0.5 &&
      validLeads.length >= 4
    ) {
      if (primaryBottleneck === "insufficient_data_collect_more_leads") {
        primaryBottleneck = "low_contact_or_high_unreachable_rate";
      }
      recommendations.push({
        severity: "high",
        code: "LOW_CONTACT_RATE",
        message: `Solo ${(contactRate.ratio * 100).toFixed(1)}% de leads llega a contacto efectivo. Refuerza velocidad inicial y cadencia multi-toque (6-8 intentos, MC-97).`,
      });
    }

    if (
      quoteToCloseRate.status === "computed" &&
      quoteToCloseRate.ratio !== null &&
      quoteToCloseRate.ratio < 0.25 &&
      quotedOrFurther >= 4
    ) {
      primaryBottleneck = "low_quote_to_close_rate";
      recommendations.push({
        severity: "high",
        code: "LOW_QUOTE_TO_CLOSE_SPIN_NEEDED",
        message: `Tasa cotización->cierre de ${(quoteToCloseRate.ratio * 100).toFixed(1)}%. Aplica diagnóstico SPIN (Implicación + Need-Payoff), oferta Good-Better-Best y seguimiento estructurado (MC-96, MC-98).`,
      });
    }

    if (staleLeads.length > 0) {
      if (primaryBottleneck === "insufficient_data_collect_more_leads") {
        primaryBottleneck = "stale_pipeline_needs_followup";
      }
      recommendations.push({
        severity: staleLeads.some((s) => s.priority === "critical") ? "critical" : "high",
        code: "STALE_LEADS_PENDING_ACTION",
        message: `Hay ${staleLeads.length} lead(s) estancado(s) sin seguimiento oportuno. Rescatarlos suele ser más rentable que comprar tráfico frío nuevo (CF-33).`,
      });
    }

    if (wonCount > 0) {
      recommendations.push({
        severity: "info",
        code: "POST_SALE_GBP_REVIEW_AND_REFERRAL",
        message: `Tienes ${wonCount} cierre(s) ganado(s): solicita reseña directa en Google Business Profile y referido al confirmar entrega exitosa (MC-83, MC-100).`,
      });
    }
  }

  const priorityRank = { critical: 0, high: 1, medium: 2 };
  staleLeads.sort(
    (a, b) =>
      priorityRank[a.priority] - priorityRank[b.priority] ||
      b.hours_since_last_activity - a.hours_since_last_activity
  );

  return {
    business_id: input.businessId,
    evaluated_at: evaluatedAt,
    valid_unique_leads: validLeads.length,
    verified_sales_count: realSales.length,
    stage_counts: {
      received_only: receivedOnly,
      contact_attempted: contactAttempted,
      contacted_or_further: contactedOrFurther,
      qualified_or_further: qualifiedOrFurther,
      quoted_or_further: quotedOrFurther,
      won: wonCount,
      lost: lostCount,
      unreachable_or_disqualified: unreachableOrDisqualified,
    },
    funnel_rates: {
      contact_rate: contactRate,
      qualification_rate: qualificationRate,
      quote_to_close_rate: quoteToCloseRate,
      overall_lead_to_win_rate: overallWinRate,
    },
    speed_to_lead: {
      measured_leads_count: measuredCount,
      configured_sla_minutes: configuredSla,
      median_first_response_minutes: medianResp,
      p90_first_response_minutes: p90Resp,
      pct_within_5_minutes: pctWithin5,
      pct_within_configured_sla: pctWithinSla,
      missing_reason: speedMissingReason,
    },
    primary_bottleneck: primaryBottleneck,
    stale_leads: staleLeads,
    recommendations,
    daily_rescue_script_prompts: [
      {
        target_stage: "received",
        channel: "whatsapp_or_call",
        template_without_pressure:
          "Hola [Nombre], gracias por escribir a [Negocio]. Vi tu consulta sobre [Oferta]. Para no hacerte perder tiempo, el rango va de [Rango] y el siguiente paso es [Cita/Cotización]. ¿Te funciona que lo revisemos en 5 min hoy?",
      },
      {
        target_stage: "quoted",
        channel: "whatsapp_or_email",
        template_without_pressure:
          "Hola [Nombre], paso brevemente sobre la propuesta que te compartí. Más allá del precio, ¿quedó alguna duda de alcance o método de pago (ej. cuotas/SINPE) para evaluar si te hace sentido avanzar esta semana?",
      },
    ],
  };
}

export interface BuildGrowthStrategyInput {
  workspaceId: string;
  businessId: string;
  demandProfile?: DemandProfile;
  targetMonthlySales?: number | null;
  targetCacShareOfMargin?: number;
  emailMonthlyVolumeEstimate?: number | null;
}

export interface GrowthStrategyBlueprint {
  status: "ready" | "missing_critical_economics" | "business_not_onboarded";
  missing_reason: string;
  business_id: string;
  ready_for_paid_scale: boolean;
  unit_economics: {
    computable: boolean;
    missing_reason: string;
    currency: string | null;
    scale: number | null;
    price_minor: number | null;
    variable_cost_minor: number | null;
    contribution_margin_minor: number | null;
    margin_ratio: RatioResult | null;
    max_break_even_cac_minor: number | null;
    recommended_target_cac_minor: number | null;
    weekly_leads_capacity: number | null;
    observed_historical_win_rate: RatioResult;
    estimated_weekly_leads_needed: number | null;
    leads_needed_missing_reason: string;
  };
  channel_roadmap: Array<{
    priority: number;
    channel: string;
    role: "capture_demand" | "create_demand" | "owned_retention" | "trust_search_later";
    rationale: string;
  }>;
  offer_and_pricing_architecture: {
    recommended_structure: string;
    payment_friction_reducers: string[];
    spin_closing_focus: string[];
    followup_cadence_summary: string;
  };
  retention_and_deliverability_checklist: {
    post_sale_actions: string[];
    email_compliance_required: string[];
    whatsapp_compliance_required: string[];
  };
  missing_business_fields: string[];
  execution_priorities_90_days?: Array<{
    phase: string;
    focus: string;
    gate_metric: string;
  }>;
}

function buildChannelRoadmap(
  demandProfile: DemandProfile | undefined,
  hasWebsite: boolean,
  hasGbp: boolean
): GrowthStrategyBlueprint["channel_roadmap"] {
  const roadmap: GrowthStrategyBlueprint["channel_roadmap"] = [];

  if (demandProfile === "urgent_existing_demand" || demandProfile === "local_recurring_service") {
    roadmap.push({
      priority: 1,
      channel: "Google Business Profile + Google Search (SEO/AEO + Search Ads)",
      role: "capture_demand",
      rationale:
        hasGbp
          ? "Captura demanda activa inmediata en mapa y buscador usando UTMs hacia CRM (MC-34, MC-75)."
          : "URGENTE: crear/optimizar Google Business Profile con categoría primaria exacta y UTMs antes de pautar (MC-75, MC-83).",
    });
    roadmap.push({
      priority: 2,
      channel: "GEO (ChatGPT Search OAI-SearchBot/Bing/IndexNow + Perplexity + AI Overviews)",
      role: "trust_search_later",
      rationale:
        hasWebsite
          ? "Asegurar SSR, cifras concretas, citas y reseñas para captar búsquedas en asistentes IA (MC-72, MC-79, MC-80)."
          : "Crear landing SSR citable con precios/rangos transparentes y Schema LocalBusiness (MC-69, MC-70).",
    });
    roadmap.push({
      priority: 3,
      channel: "Instagram Reels / TikTok / Meta Ads (CTWA o Landing)",
      role: "create_demand",
      rationale:
        "Expandir alcance fuera de la demanda buscada con piezas High-Arousal + Sends per Reach y keyword para Search Later (MC-63, MC-85).",
    });
  } else {
    roadmap.push({
      priority: 1,
      channel: "Meta Ads + Reels / TikTok / Shorts (Creación de demanda + Andromeda 3–6 conceptos)",
      role: "create_demand",
      rationale:
        "Generar demanda con conceptos distintos (Conciencia × Sofisticación) y piezas High-Arousal + Social Search (MC-07, MC-21, MC-84, MC-85).",
    });
    roadmap.push({
      priority: 2,
      channel: "Google Business Profile + SEO/AEO/GEO (Captura de Search Later)",
      role: "trust_search_later",
      rationale:
        "Quien ve el anuncio y busca la marca luego en Google/Maps/ChatGPT debe encontrar reseñas reales, precios claros y cero fricción (MC-63, MC-75, MC-79).",
    });
  }

  roadmap.push({
    priority: roadmap.length + 1,
    channel: "Base Propia (WhatsApp Opt-in + Email Lifecycle + Referidos)",
    role: "owned_retention",
    rationale:
      "Rescatar cotizaciones estancadas, activar recompra y pedir reseñas GBP/referidos tras entrega verificada (MC-99, MC-100, CF-33).",
  });

  return roadmap;
}

/**
 * Generates an actionable, full-funnel growth, pricing, closing, and retention strategy blueprint
 * strictly grounded in the business's verified Offer, Capacity, BrandProfile, and CRM history (G01, G04, MC-102).
 */
export function buildGrowthStrategyBlueprint(
  store: MarketingStore,
  input: BuildGrowthStrategyInput
): GrowthStrategyBlueprint {
  const business = store.getEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    input.businessId
  );

  if (!business) {
    return {
      status: "business_not_onboarded",
      missing_reason: `Negocio ${input.businessId} no encontrado en workspace ${input.workspaceId}; ejecuta business_onboard primero (G04).`,
      business_id: input.businessId,
      ready_for_paid_scale: false,
      unit_economics: {
        computable: false,
        missing_reason: "business_not_onboarded",
        currency: null,
        scale: null,
        price_minor: null,
        variable_cost_minor: null,
        contribution_margin_minor: null,
        margin_ratio: null,
        max_break_even_cac_minor: null,
        recommended_target_cac_minor: null,
        weekly_leads_capacity: null,
        observed_historical_win_rate: computeRatio(0, 0, "valid_unique_leads", "historical"),
        estimated_weekly_leads_needed: null,
        leads_needed_missing_reason: "business_not_onboarded",
      },
      channel_roadmap: [],
      offer_and_pricing_architecture: {
        recommended_structure: "Pendiente onboarding de oferta.",
        payment_friction_reducers: [],
        spin_closing_focus: [],
        followup_cadence_summary: "",
      },
      retention_and_deliverability_checklist: {
        post_sale_actions: [],
        email_compliance_required: [],
        whatsapp_compliance_required: [],
      },
      missing_business_fields: ["business_not_onboarded"],
    };
  }

  const offers = store.listEntities<Offer>(input.workspaceId, input.businessId, "O03_Offer");
  const activeOffer =
    offers.find((o) => o.approval_status === "approved") ?? offers[offers.length - 1] ?? null;

  const brands = store.listEntities<BrandProfile>(
    input.workspaceId,
    input.businessId,
    "O02_BrandProfile"
  );
  const brand = brands[brands.length - 1] ?? null;

  const closingDiag = diagnoseClosingPipeline(store, {
    workspaceId: input.workspaceId,
    businessId: input.businessId,
  });

  const weeklyCapacity =
    typeof business.capacity?.weekly_leads_max === "number"
      ? business.capacity.weekly_leads_max
      : null;
  const paymentMethods = Array.isArray(business.capacity?.payment_methods)
    ? (business.capacity.payment_methods as string[])
    : [];
  const salesCycleDays =
    typeof business.sales_cycle?.typical_days === "number"
      ? business.sales_cycle.typical_days
      : null;
  const hasWebsite = Boolean(business.digital_presence?.website_url);
  const hasGbp = Boolean(business.digital_presence?.google_business_profile_url);

  const price = activeOffer?.price_basis ?? null;
  const varCost = activeOffer?.variable_cost_basis ?? null;
  const targetShare =
    input.targetCacShareOfMargin !== undefined &&
    input.targetCacShareOfMargin > 0.05 &&
    input.targetCacShareOfMargin <= 0.9
      ? input.targetCacShareOfMargin
      : 0.35;

  let econComputable = false;
  let econMissingReason = "";
  let contributionMargin: number | null = null;
  let marginRatio: RatioResult | null = null;
  let maxBreakEvenCac: number | null = null;
  let recommendedTargetCac: number | null = null;

  if (!activeOffer || !price || !varCost) {
    econMissingReason =
      "Falta price_basis o variable_cost_basis en O03_Offer: no se puede calcular CAC máximo ni escalar pauta sin inventar cifras (G04, MC-102).";
  } else if (price.currency !== varCost.currency || price.scale !== varCost.scale) {
    econMissingReason = `Moneda/escala incompatible entre precio (${price.currency}/${price.scale}) y costo variable (${varCost.currency}/${varCost.scale}) (ET04).`;
  } else {
    econComputable = true;
    contributionMargin = price.amount_minor - varCost.amount_minor;
    marginRatio = computeRatio(
      contributionMargin,
      price.amount_minor,
      "offer_price_minor",
      "unit_economics"
    );
    maxBreakEvenCac = Math.max(0, contributionMargin);
    recommendedTargetCac =
      contributionMargin > 0 ? Math.floor(contributionMargin * targetShare) : 0;
  }

  let estimatedWeeklyLeadsNeeded: number | null = null;
  let leadsNeededMissingReason = "";
  const histWinRate = closingDiag.funnel_rates.overall_lead_to_win_rate;
  if (input.targetMonthlySales && input.targetMonthlySales > 0) {
    if (
      histWinRate.status === "computed" &&
      histWinRate.ratio !== null &&
      histWinRate.ratio > 0 &&
      closingDiag.valid_unique_leads >= 5
    ) {
      const targetWeeklySales = input.targetMonthlySales / 4.33;
      estimatedWeeklyLeadsNeeded = Math.ceil(targetWeeklySales / histWinRate.ratio);
    } else {
      leadsNeededMissingReason =
        "no_mature_historical_close_rate_in_crm_minimum_5_leads_required_G04";
    }
  } else {
    leadsNeededMissingReason = "target_monthly_sales_not_provided";
  }

  const positiveUnitMargin = contributionMargin !== null && contributionMargin > 0;
  const readyForPaidScale =
    econComputable && positiveUnitMargin && weeklyCapacity !== null && paymentMethods.length > 0;

  const missingCriticalReason = !econComputable
    ? econMissingReason
    : !positiveUnitMargin
      ? "Margen de contribución <= 0: corregir precio o costos antes de invertir en adquisición (MC-102)."
      : weeklyCapacity === null
        ? "Falta capacidad semanal de atención (weekly_leads_max) para evitar saturar leads y destruir Speed-to-Lead (G04)."
        : "";

  const effectiveDemandProfile: DemandProfile | undefined =
    input.demandProfile ??
    (salesCycleDays !== null && salesCycleDays >= 14 ? "considered_high_ticket" : undefined);

  const isBulkEmail = (input.emailMonthlyVolumeEstimate ?? 0) >= 5000;

  return {
    status: readyForPaidScale ? "ready" : "missing_critical_economics",
    missing_reason: missingCriticalReason,
    business_id: input.businessId,
    ready_for_paid_scale: readyForPaidScale,
    unit_economics: {
      computable: econComputable,
      missing_reason: econMissingReason,
      currency: price?.currency ?? business.reporting_currency,
      scale: price?.scale ?? 2,
      price_minor: price?.amount_minor ?? null,
      variable_cost_minor: varCost?.amount_minor ?? null,
      contribution_margin_minor: contributionMargin,
      margin_ratio: marginRatio,
      max_break_even_cac_minor: maxBreakEvenCac,
      recommended_target_cac_minor: recommendedTargetCac,
      weekly_leads_capacity: weeklyCapacity,
      observed_historical_win_rate: histWinRate,
      estimated_weekly_leads_needed: estimatedWeeklyLeadsNeeded,
      leads_needed_missing_reason: leadsNeededMissingReason,
    },
    channel_roadmap: buildChannelRoadmap(effectiveDemandProfile, hasWebsite, hasGbp),
    offer_and_pricing_architecture: {
      recommended_structure:
        "Estructurar oferta en 3 niveles (Good / Better [recomendado] / Best [ancla]) con alcance y garantía explícita (MC-98), evitando 'precio por inbox' (MC-61).",
      payment_friction_reducers:
        paymentMethods.length > 0
          ? paymentMethods.map((m) => `Habilitar y comunicar desde el anuncio/cotización: ${m}`)
          : ["Definir al menos 1 método de pago local sin fricción (ej. SINPE Móvil, Tasa Cero/MSI, Yappy, tarjeta) (MC-41)."],
      spin_closing_focus:
        salesCycleDays !== null && salesCycleDays >= 7
          ? [
              "Ciclo >= 7 días: evitar cierres agresivos de presión (MC-96 / CF-31).",
              "Usar máximo 1-2 preguntas de Situación, enfocarse en Implicación (costo de no resolver) y Need-Payoff (valor expresado por el cliente).",
              ...(brand?.palette && brand.palette.length > 0
                ? [`Mantener coherencia visual en cotización/landing con paleta (${brand.palette.join(", ")}).`]
                : []),
            ]
          : [
              "Ciclo rápido: responder en <=5 min (MC-97), confirmar necesidad/ubicación en 2 preguntas y enviar opción clara + link directo de pago/cita.",
            ],
      followup_cadence_summary:
        "Cadencia de 6-8 toques respetuosos en 10-14 días para leads cotizados o sin respuesta (MC-97), alternando valor/caso real y cierre educado sin spam.",
    },
    retention_and_deliverability_checklist: {
      post_sale_actions: [
        "Registrar venta únicamente con confirmation_basis verificable en AgentCrm (AT18).",
        "Ejecutar onboarding post-compra inmediato para asegurar uso/resultado rápido y bajar reembolsos.",
        "Al confirmar satisfacción del cliente, solicitar reseña en Google Business Profile con enlace directo y referido (MC-83, MC-100).",
      ],
      email_compliance_required: [
        "Configurar SPF + DKIM + DMARC alineado con el dominio From (obligatorio Google/Yahoo, MC-101).",
        "Mantener tasa de quejas spam < 0.3% (objetivo < 0.1%) e incluir List-Unsubscribe-Post: One-Click (RFC 8058).",
        ...(isBulkEmail
          ? ["Volumen alto declarado: validar DMARC + One-Click Unsubscribe antes del primer envío masivo."]
          : []),
      ],
      whatsapp_compliance_required: [
        "Solicitar consent_basis explícito en el primer contacto (MC-28).",
        "Respetar ventana de 24h y usar únicamente plantillas aprobadas fuera de ventana.",
      ],
    },
    missing_business_fields: business.missing_fields,
    execution_priorities_90_days: [
      {
        phase: "Días 1-30 — Cimientos sin fugas",
        focus: "Completar campos críticos faltantes, habilitar pago sin fricción, Speed-to-Lead <= 5 min y guion SPIN + Good-Better-Best.",
        gate_metric: "100% leads atendidos en tiempo y ventas registradas con confirmation_basis.",
      },
      {
        phase: "Días 31-60 — Captura + Prueba Acotada",
        focus: "Activar canales prioritarios del channel_roadmap y medir cohorte inicial separando atención de negocio (G11).",
        gate_metric: "CPQL estabilizado por debajo del CAC máximo de equilibrio.",
      },
      {
        phase: "Días 61-90 — Escala y Retención Compuesta",
        focus: "Pedir reseñas GBP post-entrega, reactivar cotizaciones estancadas y optimizar oferta en base a tasa de cierre madura.",
        gate_metric: "Contribución neta positiva (ET01) en cohorte madura.",
      },
    ],
  };
}
