import {
  Business,
  CostEntry,
  Lead,
  LeadEvent,
  Offer,
  Sale,
  nowUtc,
} from "../contracts/index.js";
import { MarketingStore } from "../workflows/store.js";
import {
  calculateExperimentEconomics,
  EconomicsReport,
} from "../metrics/economics.js";
import {
  ClosingPipelineDiagnosis,
  diagnoseClosingPipeline,
} from "./closing-and-strategy.js";

export type FunnelArchetype =
  | "whatsapp_direct_ctwa"
  | "landing_vsl_call"
  | "lead_form_to_appointment"
  | "ecommerce_self_serve";

export interface FunnelStageSpec {
  stage_key:
    | "TOF_atraccion"
    | "MOF_captura_puente"
    | "BOF_calificacion_oferta"
    | "CLOSING_cierre_pago"
    | "RETENTION_postventa_referidos";
  title: string;
  goal: string;
  required_assets: string[];
  diagnostic_metrics: string[];
  economic_gate_metrics: string[];
  forbidden_frictions: string[];
}

export interface BuildClientFunnelInput {
  workspaceId: string;
  businessId: string;
  archetype?: FunnelArchetype;
}

export interface ClientFunnelArchitecture {
  status: "ready" | "business_not_onboarded";
  missing_reason: string;
  business_id: string;
  selected_archetype: FunnelArchetype | null;
  archetype_selection_reason: string;
  stages: FunnelStageSpec[];
  missing_funnel_prerequisites: string[];
  copy_and_tracking_spec?: {
    recommended_utm_template: string;
    crm_source_id_convention: string[];
    response_sla_target_minutes: number | null;
  };
}

export interface AuditClientFunnelInput {
  workspaceId: string;
  businessId: string;
  archetype?: FunnelArchetype;
  nowIso?: string;
  staleQuoteHours?: number;
  cohortMature?: boolean;
  appointmentRemindersEnabled?: boolean | null;
  priceVisibleBeforeInbox?: boolean | null;
}

export interface FunnelDropoffStep {
  step: string;
  entered: number;
  advanced: number;
  dropped: number;
  drop_rate_pct: number | null;
  status: "computed" | "not_computable";
}

export interface FunnelBoardColumn {
  column:
    | "new_received"
    | "in_contact"
    | "qualified"
    | "quoted_or_pending"
    | "won"
    | "lost_or_disqualified";
  count: number;
  items: Array<{
    lead_id: string;
    status: Lead["qualification_status"];
    primary_source: string;
    self_reported_attribution: string | null;
    hours_since_last_activity: number;
  }>;
}

export interface SourceFunnelPerformance {
  source_id: string;
  leads_count: number;
  qualified_count: number;
  won_count: number;
  win_rate_pct: number | null;
}

export interface FunnelRepairAction {
  severity: "critical" | "high" | "medium" | "info";
  stage: FunnelStageSpec["stage_key"];
  code: string;
  message: string;
}

export interface ClientSalesFunnelAudit {
  status: "ok" | "business_not_onboarded";
  missing_reason: string;
  business_id: string;
  evaluated_at: string;
  archetype: FunnelArchetype | null;
  top_funnel_leak: string;
  dropoff_steps: FunnelDropoffStep[];
  closing_diagnosis: ClosingPipelineDiagnosis | null;
  economics_snapshot: EconomicsReport | null;
  acquisition_sources_breakdown: SourceFunnelPerformance[];
  self_reported_attribution_counts: Record<string, number>;
  funnel_board: FunnelBoardColumn[];
  structural_checklist: {
    has_website_landing: boolean;
    has_gbp_profile: boolean;
    has_payment_methods: boolean;
    has_verified_offer_economics: boolean;
    appointment_reminders_enabled: boolean | null;
    price_visible_before_inbox: boolean | null;
  };
  repair_actions: FunnelRepairAction[];
  highest_leverage_fix?: {
    target_stage: string;
    reason: string;
    recommended_first_action: string;
  };
}

function selectArchetype(
  business: Business,
  explicit?: FunnelArchetype
): { archetype: FunnelArchetype; reason: string } {
  if (explicit) {
    return { archetype: explicit, reason: "Seleccionado explícitamente por el usuario/agente." };
  }
  const cycleDays =
    typeof business.sales_cycle?.typical_days === "number"
      ? business.sales_cycle.typical_days
      : null;
  const hasWebsite = Boolean(business.digital_presence?.website_url);
  const sector = business.sector.toLowerCase();

  if (/(ecom|tienda|retail|shop|ropa|calzado)/i.test(sector) && hasWebsite) {
    return {
      archetype: "ecommerce_self_serve",
      reason: "Sector retail/ecommerce con sitio web registrado: flujo directo hacia checkout + recuperación.",
    };
  }
  if (/(salud|clinica|dental|estetica|medico|abogado|b2b|consultor)/i.test(sector) && (cycleDays ?? 0) >= 7) {
    return {
      archetype: hasWebsite ? "landing_vsl_call" : "lead_form_to_appointment",
      reason:
        hasWebsite
          ? "Servicio consultivo/clínico con ciclo >= 7 días y web disponible: landing educativa + pre-calificación + cita/llamada SPIN."
          : "Servicio consultivo/clínico sin web registrada: formulario de mayor intención + recordatorios hacia cita.",
    };
  }
  if (cycleDays !== null && cycleDays >= 14) {
    return {
      archetype: hasWebsite ? "landing_vsl_call" : "lead_form_to_appointment",
      reason: "Ciclo de venta largo (>= 14 días): requiere educación previa y diagnóstico consultivo.",
    };
  }
  return {
    archetype: "whatsapp_direct_ctwa",
    reason: "Arquetipo ágil ideal para PYMEs/LatAm con respuesta rápida por WhatsApp y pago local directo.",
  };
}

function buildStagesForArchetype(
  archetype: FunnelArchetype,
  business: Business,
  offer: Offer | null
): FunnelStageSpec[] {
  const paymentList = Array.isArray(business.capacity?.payment_methods)
    ? (business.capacity.payment_methods as string[])
    : [];
  const priceLabel = offer?.price_basis
    ? `${offer.price_basis.amount_minor / 10 ** offer.price_basis.scale} ${offer.price_basis.currency}`
    : "precio/rango pendiente de definir (no usar 'precio por inbox')";

  const bridgeAssetByType: Record<FunnelArchetype, string[]> = {
    whatsapp_direct_ctwa: [
      "Anuncio Click-to-WhatsApp con ctwa_clid + mensaje prellenado con intención",
      `Transparencia previa de precio/piso (${priceLabel}) para filtrar curiosos (MC-61)`,
    ],
    landing_vsl_call: [
      "Landing page SSR citable (SEO/AEO/GEO) con Answer Block, prueba social verificada y VSL corto",
      "Formulario multi-paso progresivo o WhatsApp con pre-calificación + self_reported_attribution",
    ],
    lead_form_to_appointment: [
      "Instant Form 'Mayor Intención' con 1-2 preguntas calificadoras obligatorias",
      "Confirmación automática + recordatorios 24h y 2h antes para frenar no-shows",
    ],
    ecommerce_self_serve: [
      "Ficha de producto SSR con JSON-LD Product/Offer, fotos reales, envíos y reseñas reales",
      "Checkout rápido con métodos locales y secuencia de carrito abandonado opt-in",
    ],
  };

  return [
    {
      stage_key: "TOF_atraccion",
      title: "1. Atracción y Descubrimiento (Ads + Viralidad + SEO/GEO/GBP)",
      goal: "Captar atención del comprador correcto (Callout honesto) y generar búsqueda de marca (Search Later).",
      required_assets: [
        "3–6 conceptos creativos distintos (Conciencia × Sofisticación) en HyperFrames + ElevenLabs",
        "Keyword hablada (ASR), en subtítulos 9:16 WCAG >=4.5:1 (OCR) y en caption (Social Search)",
        "Google Business Profile con categoría primaria exacta + web indexable por Google/Bing/OAI-SearchBot",
      ],
      diagnostic_metrics: ["Hook Rate 3s", "Sends per Reach (IG)", "Completion Rate (TT)", "Swipe-Away Rate (Shorts)"],
      economic_gate_metrics: ["CPQL por concepto/fuente", "Leads válidos por canal"],
      forbidden_frictions: [
        "Clickbait desconectado de la oferta (MC-54)",
        "Testimonios falsos con avatares IA o 'batas blancas' (MC-24, MC-65)",
      ],
    },
    {
      stage_key: "MOF_captura_puente",
      title: "2. Captura, Puente y Primer Contacto (Speed-to-Lead <= 5 min)",
      goal: "Convertir clic/búsqueda en conversación o registro válido con consentimiento y atribución intacta.",
      required_assets: [
        ...bridgeAssetByType[archetype],
        "Ingreso idempotente en AgentCrm con ctwa_clid/lead_id/UTM + '¿Cómo nos conociste?'",
      ],
      diagnostic_metrics: ["Mediana Speed-to-Lead (meta <= 5 min)", "Tasa de contacto efectivo (contact_rate)"],
      economic_gate_metrics: ["Costo por lead único válido (CPL real)"],
      forbidden_frictions: [
        "'Precio por inbox' sin rango visible (MC-61)",
        "Tardar > 1 hora en responder un lead caliente (MC-97)",
      ],
    },
    {
      stage_key: "BOF_calificacion_oferta",
      title: "3. Calificación y Diagnóstico Consultivo (SPIN + Good-Better-Best)",
      goal: "Separar curiosos de compradores reales, cuantificar implicaciones del problema y presentar 3 opciones claras.",
      required_assets: [
        "Guion SPIN breve (1-2 Situación, Problema, Implicación cuantificada, Need-Payoff)",
        "Propuesta/cotización en 3 niveles (Good / Better [recomendado] / Best) con garantía real",
      ],
      diagnostic_metrics: ["qualification_rate", "Asistencia a cita / show-up rate"],
      economic_gate_metrics: ["CPQL (Costo por Lead Calificado)"],
      forbidden_frictions: [
        "Interrogatorio policial de 10 preguntas seguidas (reactancia MC-55)",
        "Presentar un único precio sin contexto de valor o exceso de >5 opciones",
      ],
    },
    {
      stage_key: "CLOSING_cierre_pago",
      title: "4. Cierre, Seguimiento Multi-Toque y Cobro Sin Fricción",
      goal: "Convertir cotizaciones y citas en ventas verificadas (O26) reduciendo el Pain of Paying.",
      required_assets: [
        `Medios de pago locales listos: ${paymentList.length > 0 ? paymentList.join(", ") : "PENDIENTE_DEFINIR"}`,
        "Cadencia de 6-8 toques respetuosos en 10-14 días para leads en quoted / pending_customer",
        "Registro obligatorio de O26 Sale solo con factura/pasarela/POS/contrato verificable (AT18)",
      ],
      diagnostic_metrics: ["quote_to_close_rate", "Leads estancados > 48h en quoted"],
      economic_gate_metrics: ["Tasa de cierre en cohorte madura", "CAC real", "Contribución neta (ET01)"],
      forbidden_frictions: [
        "Cierres agresivos o contadores falsos de urgencia (MC-60, MC-96)",
        "Abandonar al prospecto tras 1-2 mensajes sin respuesta (MC-97)",
      ],
    },
    {
      stage_key: "RETENTION_postventa_referidos",
      title: "5. Post-Venta, Reseñas Google Maps, Retención y Referidos",
      goal: "Amortizar CAC, prevenir reembolsos, alimentar Google Business Profile y activar recompra/referidos.",
      required_assets: [
        "Mensaje/guía de onboarding inmediato post-pago para asegurar primer resultado rápido",
        "Enlace directo a reseña de Google Business Profile tras entrega confirmada (MC-100)",
        "Flujo opt-in de reactivación (WhatsApp plantilla aprobada + Email con SPF/DKIM/DMARC y One-Click Unsubscribe)",
      ],
      diagnostic_metrics: ["Velocidad mensual de reseñas GBP", "Tasa de queja spam email (<0.3%)"],
      economic_gate_metrics: ["Tasa de reembolsos (ET06)", "Ingresos de clientes recurrentes / referidos (MC-99)"],
      forbidden_frictions: [
        "Comprar reseñas falsas o pedir reseña antes de entregar valor real",
        "Enviar campañas masivas sin SPF/DKIM/DMARC ni opt-out en 1 clic (MC-101)",
      ],
    },
  ];
}

/**
 * Designs a tailored 5-stage client sales funnel blueprint grounded in the business's
 * verified offer, capacity, and digital presence (G01, G04).
 */
export function buildClientFunnelArchitecture(
  store: MarketingStore,
  input: BuildClientFunnelInput
): ClientFunnelArchitecture {
  const business = store.getEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    input.businessId
  );
  if (!business) {
    return {
      status: "business_not_onboarded",
      missing_reason: `Negocio ${input.businessId} no existe en workspace ${input.workspaceId}; ejecuta business_onboard primero.`,
      business_id: input.businessId,
      selected_archetype: null,
      archetype_selection_reason: "",
      stages: [],
      missing_funnel_prerequisites: ["business_not_onboarded"],
    };
  }

  const offers = store.listEntities<Offer>(input.workspaceId, input.businessId, "O03_Offer");
  const activeOffer =
    offers.find((o) => o.approval_status === "approved") ?? offers[offers.length - 1] ?? null;

  const { archetype, reason } = selectArchetype(business, input.archetype);
  const stages = buildStagesForArchetype(archetype, business, activeOffer);

  const prerequisites: string[] = [];
  if (!activeOffer || activeOffer.price_basis === null) {
    prerequisites.push("Definir precio o rango transparente en O03_Offer (MC-61)");
  }
  if (!Array.isArray(business.capacity?.payment_methods) || business.capacity.payment_methods.length === 0) {
    prerequisites.push("Configurar métodos de pago locales en O01_Business");
  }
  if (typeof business.capacity?.response_sla_minutes !== "number") {
    prerequisites.push("Definir SLA realista de primera respuesta (meta <= 5 min)");
  }
  if (!business.digital_presence?.google_business_profile_url) {
    prerequisites.push("Registrar Google Business Profile con UTMs para capturar Search Later y reseñas");
  }

  return {
    status: "ready",
    missing_reason: "",
    business_id: input.businessId,
    selected_archetype: archetype,
    archetype_selection_reason: reason,
    stages,
    missing_funnel_prerequisites: prerequisites,
    copy_and_tracking_spec: {
      recommended_utm_template: `?utm_source=meta_or_google&utm_medium=${archetype}&utm_campaign=funnel_${input.businessId}`,
      crm_source_id_convention: [
        "meta_ctwa",
        "google_search",
        "google_business_profile",
        "chatgpt_search",
        "perplexity",
        "social_organic",
      ],
      response_sla_target_minutes:
        typeof business.capacity?.response_sla_minutes === "number"
          ? business.capacity.response_sla_minutes
          : 5,
    },
  };
}

function makeDropoffStep(step: string, entered: number, advanced: number): FunnelDropoffStep {
  if (entered <= 0) {
    return {
      step,
      entered,
      advanced,
      dropped: 0,
      drop_rate_pct: null,
      status: "not_computable",
    };
  }
  const clampedAdv = Math.min(entered, advanced);
  const dropped = entered - clampedAdv;
  return {
    step,
    entered,
    advanced: clampedAdv,
    dropped,
    drop_rate_pct: Math.round((dropped / entered) * 10000) / 100,
    status: "computed",
  };
}

function mapStatusToBoardColumn(
  status: Lead["qualification_status"],
  isWon: boolean
): FunnelBoardColumn["column"] {
  if (isWon || status === "won") return "won";
  if (status === "received" || status === "validated") return "new_received";
  if (status === "contact_attempted" || status === "contacted") return "in_contact";
  if (status === "qualified") return "qualified";
  if (status === "quoted" || status === "pending_customer") return "quoted_or_pending";
  return "lost_or_disqualified";
}

/**
 * Performs a full-funnel audit of a client's sales pipeline: stage-by-stage drop-off leaks,
 * non-PII Kanban board, acquisition source attribution, unit economics snapshot, and repair actions.
 */
export function auditClientSalesFunnel(
  store: MarketingStore,
  input: AuditClientFunnelInput
): ClientSalesFunnelAudit {
  const evaluatedAt = input.nowIso ?? nowUtc();
  const nowMs = Date.parse(evaluatedAt);

  const business = store.getEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    input.businessId
  );

  if (!business) {
    return {
      status: "business_not_onboarded",
      missing_reason: `Negocio ${input.businessId} no encontrado en workspace ${input.workspaceId}.`,
      business_id: input.businessId,
      evaluated_at: evaluatedAt,
      archetype: null,
      top_funnel_leak: "business_not_onboarded",
      dropoff_steps: [],
      closing_diagnosis: null,
      economics_snapshot: null,
      acquisition_sources_breakdown: [],
      self_reported_attribution_counts: {},
      funnel_board: [],
      structural_checklist: {
        has_website_landing: false,
        has_gbp_profile: false,
        has_payment_methods: false,
        has_verified_offer_economics: false,
        appointment_reminders_enabled: input.appointmentRemindersEnabled ?? null,
        price_visible_before_inbox: input.priceVisibleBeforeInbox ?? null,
      },
      repair_actions: [],
    };
  }

  const { archetype } = selectArchetype(business, input.archetype);
  const closingDiag = diagnoseClosingPipeline(store, {
    workspaceId: input.workspaceId,
    businessId: input.businessId,
    nowIso: evaluatedAt,
    staleQuoteHours: input.staleQuoteHours,
  });

  const rawLeads = store.listEntities<Lead>(input.workspaceId, input.businessId, "O24_Lead");
  const allEvents = store.listEntities<LeadEvent>(input.workspaceId, input.businessId, "O25_LeadEvent");
  const rawSales = store.listEntities<Sale>(input.workspaceId, input.businessId, "O26_Sale");
  const costs = store.listEntities<CostEntry>(input.workspaceId, input.businessId, "O27_CostEntry");
  const offers = store.listEntities<Offer>(input.workspaceId, input.businessId, "O03_Offer");

  const activeOffer =
    offers.find((o) => o.approval_status === "approved") ?? offers[offers.length - 1] ?? null;

  const economics = calculateExperimentEconomics({
    currency: business.reporting_currency,
    scale: activeOffer?.price_basis?.scale ?? 2,
    cohortMature: input.cohortMature ?? false,
    windowLabel: "client_funnel_audit",
    leads: rawLeads,
    sales: rawSales,
    costs,
  });

  // Drop-off steps
  const sc = closingDiag.stage_counts;
  const dropoffSteps: FunnelDropoffStep[] = [
    makeDropoffStep("1_captura_a_contacto", closingDiag.valid_unique_leads, sc.contacted_or_further),
    makeDropoffStep("2_contacto_a_calificacion", sc.contacted_or_further, sc.qualified_or_further),
    makeDropoffStep("3_calificacion_a_cotizacion", sc.qualified_or_further, sc.quoted_or_further),
    makeDropoffStep("4_cotizacion_a_cierre", sc.quoted_or_further, sc.won),
  ];

  // Top leak detection
  let topLeak = "insufficient_leads_to_measure_leak";
  let worstDropPct = -1;
  for (const step of dropoffSteps) {
    if (step.status === "computed" && step.entered >= 2 && (step.drop_rate_pct ?? 0) > worstDropPct) {
      worstDropPct = step.drop_rate_pct ?? 0;
      topLeak = `${step.step} (fuga de ${step.drop_rate_pct}%: ${step.dropped}/${step.entered})`;
    }
  }

  // Board & source breakdown (excluding test/merged duplicates, hiding raw PII contact_reference)
  const validLeads = rawLeads.filter(
    (l) => l.dedup_status !== "test_lead" && l.dedup_status !== "merged_duplicate"
  );
  const realSales = rawSales.filter((s) => s.confirmation_basis !== "synthetic_test_sale");
  const saleLeadIds = new Set<string>();
  for (const s of realSales) {
    for (const lid of s.lead_ids) saleLeadIds.add(lid);
  }

  const eventsByLead = new Map<string, LeadEvent[]>();
  for (const ev of allEvents) {
    const arr = eventsByLead.get(ev.lead_id) ?? [];
    arr.push(ev);
    eventsByLead.set(ev.lead_id, arr);
  }
  for (const arr of eventsByLead.values()) {
    arr.sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at));
  }

  const columnsOrder: FunnelBoardColumn["column"][] = [
    "new_received",
    "in_contact",
    "qualified",
    "quoted_or_pending",
    "won",
    "lost_or_disqualified",
  ];
  const boardMap = new Map<FunnelBoardColumn["column"], FunnelBoardColumn["items"]>();
  for (const col of columnsOrder) boardMap.set(col, []);

  const sourceStats = new Map<string, { leads: number; qualified: number; won: number }>();
  const selfReportedCounts: Record<string, number> = {};

  const QUAL_STATES = new Set<Lead["qualification_status"]>(["qualified", "quoted", "won", "lost"]);

  for (const lead of validLeads) {
    const events = eventsByLead.get(lead.id) ?? [];
    const lastEv = events[events.length - 1];
    const lastMs = lastEv ? Date.parse(lastEv.occurred_at) : Date.parse(lead.received_at);
    const hoursAgo = Number.isFinite(lastMs)
      ? Math.round(Math.max(0, (nowMs - lastMs) / 3600000) * 100) / 100
      : 0;
    const isWon = lead.qualification_status === "won" || saleLeadIds.has(lead.id);
    const col = mapStatusToBoardColumn(lead.qualification_status, isWon);
    const primarySource = lead.source_ids[0] ?? "unspecified";

    boardMap.get(col)?.push({
      lead_id: lead.id,
      status: lead.qualification_status,
      primary_source: primarySource,
      self_reported_attribution: lead.self_reported_attribution ?? null,
      hours_since_last_activity: hoursAgo,
    });

    const visitedQual =
      isWon ||
      QUAL_STATES.has(lead.qualification_status) ||
      events.some((e) => QUAL_STATES.has(e.new_state));

    const prevSource = sourceStats.get(primarySource) ?? { leads: 0, qualified: 0, won: 0 };
    prevSource.leads += 1;
    if (visitedQual) prevSource.qualified += 1;
    if (isWon) prevSource.won += 1;
    sourceStats.set(primarySource, prevSource);

    if (lead.self_reported_attribution) {
      const key = lead.self_reported_attribution.trim();
      if (key) {
        selfReportedCounts[key] = (selfReportedCounts[key] ?? 0) + 1;
      }
    }
  }

  const funnelBoard: FunnelBoardColumn[] = columnsOrder.map((col) => {
    const items = boardMap.get(col) ?? [];
    return { column: col, count: items.length, items };
  });

  const acquisitionSourcesBreakdown: SourceFunnelPerformance[] = [...sourceStats.entries()]
    .map(([sourceId, st]) => ({
      source_id: sourceId,
      leads_count: st.leads,
      qualified_count: st.qualified,
      won_count: st.won,
      win_rate_pct: st.leads > 0 ? Math.round((st.won / st.leads) * 10000) / 100 : null,
    }))
    .sort((a, b) => b.won_count - a.won_count || b.leads_count - a.leads_count);

  const hasWebsite = Boolean(business.digital_presence?.website_url);
  const hasGbp = Boolean(business.digital_presence?.google_business_profile_url);
  const hasPayments =
    Array.isArray(business.capacity?.payment_methods) &&
    business.capacity.payment_methods.length > 0;
  const hasOfferEcon = Boolean(activeOffer?.price_basis && activeOffer?.variable_cost_basis);

  const repairActions: FunnelRepairAction[] = [];

  if (input.priceVisibleBeforeInbox === false) {
    repairActions.push({
      severity: "critical",
      stage: "MOF_captura_puente",
      code: "PRICE_BY_INBOX_FRICTION",
      message: "Se declaró que el precio se oculta hasta el inbox: en LatAm genera desconfianza y satura de curiosos no calificados (MC-61).",
    });
  }
  if (!hasOfferEcon) {
    repairActions.push({
      severity: "high",
      stage: "BOF_calificacion_oferta",
      code: "MISSING_OFFER_UNIT_ECONOMICS",
      message: "Completa precio y costo variable en O03_Offer para calcular CPQL/CAC objetivo antes de escalar el embudo (G04).",
    });
  }
  if (!hasPayments) {
    repairActions.push({
      severity: "high",
      stage: "CLOSING_cierre_pago",
      code: "MISSING_LOCAL_PAYMENT_METHODS",
      message: "Registra medios de pago sin fricción (SINPE Móvil, Tasa Cero/MSI, Yappy, tarjeta) para aliviar Pain of Paying (MC-41).",
    });
  }
  if (
    archetype === "lead_form_to_appointment" ||
    archetype === "landing_vsl_call"
  ) {
    if (input.appointmentRemindersEnabled === false) {
      repairActions.push({
        severity: "high",
        stage: "BOF_calificacion_oferta",
        code: "MISSING_APPOINTMENT_REMINDERS",
        message: "Embudo basado en citas sin recordatorios confirmados: activa confirmación instantánea + recordatorios 24h y 2h antes para reducir no-shows.",
      });
    }
  }
  if (!hasGbp) {
    repairActions.push({
      severity: "medium",
      stage: "RETENTION_postventa_referidos",
      code: "MISSING_GBP_FOR_REVIEWS_AND_SEARCH_LATER",
      message: "Conecta Google Business Profile con UTMs para capturar tráfico Search Later y acumular reseñas reales post-venta (MC-63, MC-100).",
    });
  }
  if (closingDiag.stale_leads.length > 0) {
    repairActions.push({
      severity: closingDiag.stale_leads.some((s) => s.priority === "critical") ? "critical" : "high",
      stage: "CLOSING_cierre_pago",
      code: "RECOVER_STALE_FUNNEL_LEADS",
      message: `Atiende primero los ${closingDiag.stale_leads.length} lead(s) estancado(s) del tablero antes de aumentar inversión en TOF.`,
    });
  }

  return {
    status: "ok",
    missing_reason: "",
    business_id: input.businessId,
    evaluated_at: evaluatedAt,
    archetype,
    top_funnel_leak: topLeak,
    dropoff_steps: dropoffSteps,
    closing_diagnosis: closingDiag,
    economics_snapshot: economics,
    acquisition_sources_breakdown: acquisitionSourcesBreakdown,
    self_reported_attribution_counts: selfReportedCounts,
    funnel_board: funnelBoard,
    structural_checklist: {
      has_website_landing: hasWebsite,
      has_gbp_profile: hasGbp,
      has_payment_methods: hasPayments,
      has_verified_offer_economics: hasOfferEcon,
      appointment_reminders_enabled: input.appointmentRemindersEnabled ?? null,
      price_visible_before_inbox: input.priceVisibleBeforeInbox ?? null,
    },
    repair_actions: repairActions,
    highest_leverage_fix: (() => {
      const topRepair = repairActions[0] ?? null;
      return {
        target_stage: topRepair?.stage ?? "MOF_captura_puente",
        reason: topRepair?.message ?? `Fuga principal observada: ${topLeak}.`,
        recommended_first_action:
          closingDiag.stale_leads.length > 0
            ? `Rescatar primero ${closingDiag.stale_leads.length} lead(s) estancado(s) antes de aumentar gasto TOF.`
            : topRepair?.message ?? "Capturar más cohorte real manteniendo Speed-to-Lead <= 5 min.",
      };
    })(),
  };
}
