import {
  BrandProfile,
  Business,
  CostEntry,
  Experiment,
  KnowledgeSource,
  Lead,
  Offer,
  Sale,
} from "../contracts/index.js";
import { SupportedCountryCode } from "../market/country-intelligence.js";
import { MarketingStore } from "../workflows/store.js";

export type BusinessLifecycleStageId =
  | "stage_0_idea_and_validation"
  | "stage_1_legal_brand_and_web"
  | "stage_2_funnel_and_first_leads"
  | "stage_3_closing_and_first_sales"
  | "stage_4_economics_and_scale"
  | "stage_5_team_and_expansion";

export interface SubagentBlueprint {
  subagent_id: string;
  role: string;
  target_stages: BusinessLifecycleStageId[];
  mission: string;
  allowed_mcp_tools: string[];
  required_skills: string[];
  guardrails: string[];
  ready_prompt_template: string;
}

export const ZOKRAL_SUBAGENT_BLUEPRINTS: SubagentBlueprint[] = [
  {
    subagent_id: "subagent_validator_0_to_1",
    role: "Validador 0->1, País y Legal/Impuestos",
    target_stages: ["stage_0_idea_and_validation", "stage_1_legal_brand_and_web"],
    mission:
      "Validar viabilidad financiera mínima, punto de equilibrio sin inventar costos, noticias locales y requisitos tributarios/legales oficiales por país (ej. TRIBU-CR en CR, SAT en MX, ARCA en AR).",
    allowed_mcp_tools: [
      "product_reality_panel",
      "product_record_real_conversation",
      "business_zero_to_one_plan",
      "market_country_tax_and_laws",
      "market_country_news_intel",
      "business_onboard",
    ],
    required_skills: ["skills/talent-market-and-launch/SKILL.md", "skills/epistemic-honesty/SKILL.md"],
    guardrails: [
      "Nunca inventar precios, costos fijos ni tarifas tributarias; usar null + missing_reason (G04).",
      "Recordar que market_country_tax_and_laws orienta hacia portales oficiales y requiere validación CPA/abogado.",
    ],
    ready_prompt_template:
      "Actúa como Validador 0->1 de Zokral para el negocio '{{business_name}}' en '{{country_code}}' (nicho: '{{niche}}'). Ejecuta product_reality_panel y product_record_real_conversation. El ensayo de personas es hipótesis. La decisión solo cambia con números declarados o con 5 conversaciones sobre lo que la gente ya hizo. No inventes cifras.",
  },
  {
    subagent_id: "subagent_niche_strategist",
    role: "Estratega de Nicho y Oferta Ganadora (ODI + Blue Ocean)",
    target_stages: ["stage_0_idea_and_validation", "stage_2_funnel_and_first_leads", "stage_5_team_and_expansion"],
    mission:
      "Descubrir dolores desatendidos en el mercado mediante Ulwick ODI, construir Matriz ERRC (Blue Ocean) y diseñar experimentos O15 acotados al riesgo antes de pautar.",
    allowed_mcp_tools: [
      "niche_value_innovation",
      "social_research_public",
      "market_country_news_intel",
    ],
    required_skills: ["skills/offer-and-psychology/SKILL.md", "skills/social-research/SKILL.md"],
    guardrails: [
      "Advertir explícitamente cuando las oportunidades ODI provengan solo de hipótesis internas (CF-35).",
      "Prohibido lanzar experimento pago sin economía unitaria básica verificada.",
    ],
    ready_prompt_template:
      "Actúa como Estratega de Nicho ODI/ERRC para business_id='{{business_id}}'. Analiza qué frustra a los clientes frente a la competencia con social_research_public y niche_value_innovation, y define una propuesta diferenciadora sin bajar precios.",
  },
  {
    subagent_id: "subagent_brand_anti_slop",
    role: "Director de Branding WCAG y Web Anti-AI-Slop",
    target_stages: ["stage_1_legal_brand_and_web"],
    mission:
      "Asegurar identidad visual diferenciada (60-30-10, SVG limpio, monocromo 32px), contraste WCAG 2.1 AA y auditar páginas web/landings para eliminar estética genérica AI slop.",
    allowed_mcp_tools: [
      "brand_research_visual_associations",
      "brand_identity_audit",
      "color_logo_svg",
      "brand_export_production_kit",
    ],
    required_skills: ["skills/brand-identity-and-visual/SKILL.md", "skills/anti-ai-slop-web/SKILL.md"],
    guardrails: [
      "Nunca aprobar paletas pastel sin contraste >= 4.5:1 ni HTML con señales heavy_ai_slop.",
      "Rechazar métricas de vanidad inventadas (ej. '99.99%' o '+10,000 clientes' sin fuente).",
    ],
    ready_prompt_template:
      "Actúa como Director de Branding y Web Anti-AI-Slop para business_id='{{business_id}}' (nicho '{{niche}}'). Ejecuta brand_identity_audit con paleta, logo y HTML/URL; corrige cada señal detectada en slop_audit hasta lograr estado clean_studio_grade y contraste WCAG AA.",
  },
  {
    subagent_id: "subagent_seo_geo_auditor",
    role: "Auditor SEO Técnico, Google Maps (GBP) y Buscadores IA (GEO)",
    target_stages: ["stage_1_legal_brand_and_web", "stage_2_funnel_and_first_leads"],
    mission:
      "Verificar indexabilidad real para Googlebot, Bingbot, ChatGPT Search (OAI-SearchBot) y Perplexity, estructurar JSON-LD veraz y medir Google Business Profile con UTMs.",
    allowed_mcp_tools: ["seo_geo_audit"],
    required_skills: ["skills/seo-aeo-geo-gbp/SKILL.md", "skills/epistemic-honesty/SKILL.md"],
    guardrails: [
      "Nunca declarar que el sitio ya posiciona sin Search Console / Bing Webmaster verificados.",
      "Separar explícitamente permisos de OAI-SearchBot (búsqueda) de GPTBot (entrenamiento).",
    ],
    ready_prompt_template:
      "Actúa como Auditor SEO/AEO/GEO para business_id='{{business_id}}'. Audita la URL pública con seo_geo_audit, prioriza bloqueadores críticos del priority_action_plan y entrega snippets exactos de robots.txt, JSON-LD y URL con UTMs para GBP.",
  },
  {
    subagent_id: "subagent_funnel_architect",
    role: "Arquitecto de Embudos y CRO (WhatsApp / Landing / Citas)",
    target_stages: ["stage_2_funnel_and_first_leads", "stage_3_closing_and_first_sales"],
    mission:
      "Diseñar el embudo óptimo de 5 etapas, eliminar fricciones (como 'precio por inbox') y auditar fugas en el tablero Kanban sin exponer PII.",
    allowed_mcp_tools: [
      "funnel_design_client",
      "funnel_audit_and_board",
      "crm_intake_lead",
      "whatsapp_process_inbound",
      "appointments_guard_no_shows",
    ],
    required_skills: ["skills/cro-and-whatsapp-funnels/SKILL.md", "skills/agent-crm-ops/SKILL.md"],
    guardrails: [
      "Aislar estrictamente datos por business_id (G01) y exigir consent_basis en cada lead.",
      "Priorizar la fuga de mayor palanca (highest_leverage_fix) antes de comprar tráfico frío.",
    ],
    ready_prompt_template:
      "Actúa como Arquitecto de Embudos para business_id='{{business_id}}'. Ejecuta funnel_design_client y funnel_audit_and_board, identifica la fuga principal y configura reglas de UTM y SLA <= 5 minutos.",
  },
  {
    subagent_id: "subagent_closer_pipeline",
    role: "Especialista en Closing SPIN y Rescate de Pipeline",
    target_stages: ["stage_3_closing_and_first_sales", "stage_4_economics_and_scale"],
    mission:
      "Reducir Speed-to-Lead a <= 5 min, rescatar cotizaciones estancadas sin presión manipuladora y exigir comprobante verificable para cada venta registrada.",
    allowed_mcp_tools: [
      "sales_diagnose_closing",
      "quote_create_interactive",
      "quote_accept_and_collect",
      "collections_audit_and_nudge",
      "crm_get_summary",
      "crm_transition_lead",
      "crm_record_sale",
    ],
    required_skills: ["skills/closing-and-retention/SKILL.md", "skills/agent-crm-ops/SKILL.md"],
    guardrails: [
      "Prohibido registrar O26 Sale por un 'me interesa' verbal; exigir factura/SINPE/POS/contrato (AT18).",
      "Respetar cadencia educativa de 6-8 toques sin urgencias falsas (CF-31).",
    ],
    ready_prompt_template:
      "Actúa como Closer SPIN y Gestor de Pipeline para business_id='{{business_id}}'. Ejecuta crm_get_summary y sales_diagnose_closing; lista leads urgentes, prepara mensajes de rescate sin presión y valida comprobantes antes de llamar crm_record_sale.",
  },
  {
    subagent_id: "subagent_growth_economist_and_talent",
    role: "Economista de Escala (ET01..ET06) y Reclutador Estructurado",
    target_stages: ["stage_4_economics_and_scale", "stage_5_team_and_expansion"],
    mission:
      "Evaluar CPQL, CAC y contribución neta en cohortes maduras antes de escalar anuncios, y reclutar personal clave mediante APIs/LinkedIn + rúbrica 0-100 y prueba práctica.",
    allowed_mcp_tools: [
      "metrics_evaluate_economics",
      "finance_reconcile_margin_watch",
      "ops_run_weekly_watch",
      "meta_read_insights",
      "growth_build_strategy",
      "talent_search_jobs_and_profiles",
      "talent_rank_candidates",
    ],
    required_skills: [
      "skills/experiment-economics/SKILL.md",
      "skills/meta-ads-execution/SKILL.md",
      "skills/talent-market-and-launch/SKILL.md",
    ],
    guardrails: [
      "Nunca recomendar escalar gasto con cohort_status provisional ni contribución neta negativa (G11/G15).",
      "Nunca inventar experiencia ni salarios faltantes en candidatos; exigir work sample antes de contratar.",
    ],
    ready_prompt_template:
      "Actúa como Economista de Escala y Talento para business_id='{{business_id}}'. Revisa metrics_evaluate_economics y growth_build_strategy; si el margen sostiene expansión y falta capacidad semanal, busca y rankea candidatos con talent_search_jobs_and_profiles y talent_rank_candidates.",
  },
];

export const CLOSELOOP_SUBAGENT_BLUEPRINTS = ZOKRAL_SUBAGENT_BLUEPRINTS;

export interface DiagnoseBusinessStageInput {
  workspaceId: string;
  businessId?: string | null;
  businessName?: string;
  niche?: string;
  countryCode?: SupportedCountryCode;
  currency?: string;
  hasLegalTaxSetup?: boolean | null;
  hasBrandAndWeb?: boolean | null;
  hasActiveTrafficOrLeads?: boolean | null;
  hasVerifiedSales?: boolean | null;
  teamCapacitySaturated?: boolean | null;
}

export interface OpenFront {
  front_id: "validation" | "presence" | "demand" | "closing" | "economics" | "team";
  status: "open" | "clear";
  plain_title: string;
  why: string;
  next_action: string;
}

export interface StageStatusEntry {
  stage_id: BusinessLifecycleStageId;
  stage_number: number;
  title: string;
  status: "completed" | "current" | "upcoming";
  goal: string;
  exit_criteria: string[];
  mcp_tools: string[];
  recommended_subagent_ids: string[];
}

export interface BusinessStageDiagnosisResult {
  status: "ok";
  business_id: string | null;
  current_stage: {
    stage_id: BusinessLifecycleStageId;
    stage_number: number;
    title: string;
    confidence: "verified_from_sqlite" | "self_reported_diagnostic" | "initial_default";
    why_you_are_here: string;
  };
  observed_sqlite_signals: {
    onboarded: boolean;
    has_offer_with_price_and_cost: boolean;
    has_brand_profile: boolean;
    has_website_and_gbp: boolean;
    has_public_presence: boolean;
    seo_or_brand_audit_count: number;
    valid_leads_count: number;
    unanswered_leads_count: number;
    quoted_leads_count: number;
    verified_sales_count: number;
    cost_entries_count: number;
    experiments_count: number;
    missing_business_fields: string[];
  } | null;
  missing_diagnostic_signals: string[];
  stage_roadmap: StageStatusEntry[];
  recommended_next_actions: Array<{
    step: number;
    mcp_tool: string;
    reason: string;
  }>;
  /** Varios frentes pueden estar abiertos a la vez. Un lead sin respuesta no cierra la economía. */
  open_fronts: OpenFront[];
  ready_to_use_subagents: SubagentBlueprint[];
}

function renderTemplate(
  template: string,
  vars: { business_id: string; business_name: string; country_code: string; niche: string },
): string {
  return template
    .replaceAll("{{business_id}}", vars.business_id)
    .replaceAll("{{business_name}}", vars.business_name)
    .replaceAll("{{country_code}}", vars.country_code)
    .replaceAll("{{niche}}", vars.niche);
}

/**
 * Diagnoses the exact business lifecycle stage (Stage 0..5) using verified SQLite state
 * (or honest self-reported/missing signals if not yet onboarded) and routes directly to
 * the exact CloseLoop MCP tools and ready-to-launch specialist subagents.
 */
export function diagnoseBusinessStageAndRouting(
  store: MarketingStore | null,
  input: DiagnoseBusinessStageInput,
): BusinessStageDiagnosisResult {
  const bizId = input.businessId?.trim() ? input.businessId.trim() : null;
  const missingSignals: string[] = [];

  let observed: BusinessStageDiagnosisResult["observed_sqlite_signals"] = null;
  let businessName = input.businessName?.trim() || "Tu Negocio";
  let niche = input.niche?.trim() || "tu nicho";
  let countryCode = input.countryCode ?? "CR";
  let weeklyCapacity: number | null = null;

  if (store && bizId) {
    const biz = store.getEntity<Business>(input.workspaceId, bizId, "O01_Business", bizId);
    const brands = store.listEntities<BrandProfile>(input.workspaceId, bizId, "O02_BrandProfile");
    const offers = store.listEntities<Offer>(input.workspaceId, bizId, "O03_Offer");
    const leads = store.listEntities<Lead>(input.workspaceId, bizId, "O24_Lead");
    const sales = store.listEntities<Sale>(input.workspaceId, bizId, "O26_Sale");
    const costs = store.listEntities<CostEntry>(input.workspaceId, bizId, "O27_CostEntry");
    const exps = store.listEntities<Experiment>(input.workspaceId, bizId, "O15_Experiment");
    const sources = store.listEntities<KnowledgeSource>(input.workspaceId, bizId, "O07_KnowledgeSource");

    if (biz) {
      businessName = biz.name;
      niche = biz.sector;
      countryCode = (biz.country as SupportedCountryCode) || countryCode;
      weeklyCapacity =
        typeof biz.capacity?.weekly_leads_max === "number" ? biz.capacity.weekly_leads_max : null;
    }

    const presence = biz?.digital_presence as
      | { website_url?: unknown; google_business_profile_url?: unknown }
      | undefined;
    const hasWebsite = typeof presence?.website_url === "string" && presence.website_url.length > 0;
    const hasGbp =
      typeof presence?.google_business_profile_url === "string" &&
      presence.google_business_profile_url.length > 0;

    const validLeads = leads.filter(
      (l) => l.dedup_status !== "test_lead" && l.qualification_status !== "invalid" && l.qualification_status !== "duplicate",
    );
    const realSales = sales.filter((s) => s.confirmation_basis !== "synthetic_test_sale");
    const auditCount = sources.filter(
      (s) => s.kind === "seo_geo_audit" || s.kind === "brand_identity_audit" || s.kind.startsWith("country_tax_laws"),
    ).length;

    observed = {
      onboarded: biz !== null,
      has_offer_with_price_and_cost: offers.some(
        (o) => o.price_basis !== null && o.variable_cost_basis !== null,
      ),
      has_brand_profile: brands.length > 0,
      has_website_and_gbp: hasWebsite && hasGbp,
      has_public_presence: hasWebsite || hasGbp,
      seo_or_brand_audit_count: auditCount,
      valid_leads_count: validLeads.length,
      unanswered_leads_count: validLeads.filter((l) => l.qualification_status === "received").length,
      quoted_leads_count: validLeads.filter(
        (l) => l.qualification_status === "quoted" || l.qualification_status === "pending_customer",
      ).length,
      verified_sales_count: realSales.length,
      cost_entries_count: costs.length,
      experiments_count: exps.length,
      missing_business_fields: biz?.missing_fields ?? ["business_not_onboarded"],
    };

    if (!biz) {
      missingSignals.push(`Negocio '${bizId}' aún no está registrado en SQLite (ejecutar business_onboard o business_zero_to_one_plan).`);
    } else if (biz.missing_fields.length > 0) {
      missingSignals.push(...biz.missing_fields);
    }
  } else {
    missingSignals.push("No se indicó business_id en SQLite; diagnóstico evaluado con señales declaradas o por defecto (G04).");
  }

  let currentId: BusinessLifecycleStageId;
  let confidence: BusinessStageDiagnosisResult["current_stage"]["confidence"];
  let whyHere: string;

  if (observed && observed.onboarded) {
    confidence = "verified_from_sqlite";
    const teamSaturated =
      input.teamCapacitySaturated === true ||
      (weeklyCapacity !== null && observed.valid_leads_count >= weeklyCapacity);

    const hasPresence = observed.has_public_presence || input.hasBrandAndWeb === true;
    const attentionDebt = observed.unanswered_leads_count + observed.quoted_leads_count;

    if (!observed.has_offer_with_price_and_cost) {
      currentId = "stage_0_idea_and_validation";
      whyHere = "Falta el precio o el costo de cada venta. Sin esos dos números no se sabe si queda ganancia.";
    } else if (!hasPresence) {
      currentId = "stage_1_legal_brand_and_web";
      whyHere = "El precio ya está. Falta un lugar donde la gente te encuentre: tu página o tu ficha de Google. No hace falta tener las dos para seguir.";
    } else if (observed.verified_sales_count === 0 && observed.valid_leads_count === 0) {
      currentId = "stage_2_funnel_and_first_leads";
      whyHere = "La base está. Todavía no hay personas interesadas anotadas. El siguiente paso es conseguir la primera y guardarla.";
    } else if (observed.verified_sales_count === 0) {
      currentId = "stage_3_closing_and_first_sales";
      whyHere = `Hay ${observed.valid_leads_count} persona(s) interesada(s) y ninguna venta con comprobante. ${attentionDebt} siguen sin respuesta o con cotización abierta.`;
    } else if (teamSaturated) {
      currentId = "stage_5_team_and_expansion";
      whyHere = `Hay ${observed.verified_sales_count} venta(s) con comprobante y la capacidad está llena. Se puede medir la ganancia y, en paralelo, buscar ayuda.`;
    } else {
      currentId = "stage_4_economics_and_scale";
      whyHere =
        attentionDebt > 0
          ? `Hay ${observed.verified_sales_count} venta(s) con comprobante y ${attentionDebt} persona(s) sin cerrar. Medir la ganancia no espera a que la bandeja quede en cero.`
          : `Hay ${observed.verified_sales_count} venta(s) con comprobante. Toca ver si queda ganancia antes de gastar más en publicidad.`;
    }
  } else {
    confidence =
      input.hasLegalTaxSetup !== undefined ||
      input.hasBrandAndWeb !== undefined ||
      input.hasActiveTrafficOrLeads !== undefined ||
      input.hasVerifiedSales !== undefined
        ? "self_reported_diagnostic"
        : "initial_default";

    if (input.teamCapacitySaturated) {
      currentId = "stage_5_team_and_expansion";
      whyHere = "Declaraste saturación de capacidad del fundador/equipo actual: toca estandarizar entrega y reclutar personal calificado por evidencia.";
    } else if (input.hasVerifiedSales) {
      currentId = "stage_4_economics_and_scale";
      whyHere = "Declaraste ventas reales verificadas: el siguiente paso crítico es auditar CPQL, CAC real y margen neto antes de aumentar gasto publicitario.";
    } else if (input.hasActiveTrafficOrLeads) {
      currentId = "stage_3_closing_and_first_sales";
      whyHere = "Ya recibes prospectos o tráfico, pero falta convertirlos en ventas registradas con comprobante: prioriza Speed-to-Lead y cierre SPIN.";
    } else if (input.hasBrandAndWeb) {
      currentId = "stage_2_funnel_and_first_leads";
      whyHere = "Ya tienes base legal, marca y sitio/landing: el cuello de botella ahora es diseñar tu embudo y captar tus primeros leads trazables.";
    } else if (input.hasLegalTaxSetup) {
      currentId = "stage_1_legal_brand_and_web";
      whyHere = "Tienes idea y avance legal/tributario, pero falta identidad profesional WCAG/SVG, web Anti-AI-Slop y visibilidad en Google/Maps/ChatGPT.";
    } else {
      currentId = "stage_0_idea_and_validation";
      whyHere = "Etapa de arranque desde 0: primero valida demanda real, punto de equilibrio sin inventar costos e impuestos/leyes oficiales en tu país antes de gastar en branding o pauta.";
    }
  }

  const orderedStages: Array<Omit<StageStatusEntry, "status">> = [
    {
      stage_id: "stage_0_idea_and_validation",
      stage_number: 0,
      title: "Etapa 0 — Validación 0→1, Impuestos País y Diferencial",
      goal: "Comprobar que el problema existe, que el margen unitario da positivo y conocer obligaciones tributarias/legales del país antes de gastar.",
      exit_criteria: [
        "Precio, costo variable y punto de equilibrio calculados sin cifras inventadas (G04).",
        "Portales tributarios y permisos revisados (ej. TRIBU-CR en CR, SAT en MX, ARCA en AR).",
        "Diferencial ODI + Blue Ocean ERRC definido sin competir por precio.",
      ],
      mcp_tools: [
        "product_reality_panel",
        "product_record_real_conversation",
        "business_zero_to_one_plan",
        "market_country_tax_and_laws",
        "market_country_news_intel",
        "niche_value_innovation",
      ],
      recommended_subagent_ids: ["subagent_validator_0_to_1", "subagent_niche_strategist"],
    },
    {
      stage_id: "stage_1_legal_brand_and_web",
      stage_number: 1,
      title: "Etapa 1 — Alta en CRM, Marca WCAG y Web Anti-AI-Slop",
      goal: "Construir confianza inmediata sin aspecto genérico y asegurar que Google, Maps y ChatGPT encuentren e indexen al negocio.",
      exit_criteria: [
        "Negocio y oferta inicial dados de alta en SQLite (`business_onboard`).",
        "Logo SVG limpio (funcional en B/N y 32px), contraste WCAG AA y HTML calificado clean_studio_grade (`brand_identity_audit`).",
        "URL indexable para Googlebot/Bingbot/OAI-SearchBot y ficha Google Business Profile con UTM (`seo_geo_audit`).",
      ],
      mcp_tools: [
        "business_onboard",
        "brand_identity_audit",
        "seo_geo_audit",
        "social_research_public",
      ],
      recommended_subagent_ids: ["subagent_brand_anti_slop", "subagent_seo_geo_auditor"],
    },
    {
      stage_id: "stage_2_funnel_and_first_leads",
      stage_number: 2,
      title: "Etapa 2 — Arquitectura de Embudo y Primeros Leads Trazables",
      goal: "Conectar atracción orgánica/paga con un puente sin fricción hacia WhatsApp, cita o compra.",
      exit_criteria: [
        "Arquetipo de embudo diseñado en 5 etapas con UTM e IDs de fuente (`funnel_design_client`).",
        "Primeros leads ingresados con idempotencia y consentimiento (`crm_intake_lead`).",
        "Reglas claras de precio visible (sin 'precio por inbox' MC-61).",
      ],
      mcp_tools: [
        "funnel_design_client",
        "growth_build_strategy",
        "crm_intake_lead",
        "social_research_public",
      ],
      recommended_subagent_ids: ["subagent_funnel_architect", "subagent_niche_strategist"],
    },
    {
      stage_id: "stage_3_closing_and_first_sales",
      stage_number: 3,
      title: "Etapa 3 — Speed-to-Lead <= 5 min, Closing SPIN y Ventas Reales",
      goal: "Detener fugas de prospectos ya captados, rescatar cotizaciones estancadas y cobrar ventas con comprobante.",
      exit_criteria: [
        "Mediana Speed-to-Lead <= 5 min medida en CRM (`sales_diagnose_closing`).",
        "Propuesta Good-Better-Best + seguimiento respetuoso 6-8 toques activo.",
        "Primeras ventas registradas con confirmation_basis verificable (`crm_record_sale`).",
      ],
      mcp_tools: [
        "sales_diagnose_closing",
        "funnel_audit_and_board",
        "crm_get_summary",
        "crm_transition_lead",
        "crm_record_sale",
      ],
      recommended_subagent_ids: ["subagent_closer_pipeline", "subagent_funnel_architect"],
    },
    {
      stage_id: "stage_4_economics_and_scale",
      stage_number: 4,
      title: "Etapa 4 — Economía Real (CPQL / CAC) y Escala Controlada",
      goal: "Validar rentabilidad real sobre cohortes maduras antes de subir presupuesto en Meta/Google Ads.",
      exit_criteria: [
        "CPQL, CAC, tasa de cierre y contribución neta positiva en cohorte madura (`metrics_evaluate_economics`).",
        "Lectura limpia de Meta Ads sin confundir CTR con utilidad (`meta_read_insights`).",
        "Plan a 90 días y reseñas reales en Google Business Profile en marcha.",
      ],
      mcp_tools: [
        "metrics_evaluate_economics",
        "meta_read_insights",
        "growth_build_strategy",
        "funnel_audit_and_board",
      ],
      recommended_subagent_ids: ["subagent_growth_economist_and_talent", "subagent_closer_pipeline"],
    },
    {
      stage_id: "stage_5_team_and_expansion",
      stage_number: 5,
      title: "Etapa 5 — Reclutamiento Calificado y Expansión de Nicho",
      goal: "Contratar personal clave (closers, operadores, marketing) sin intuición y lanzar nuevas líneas de valor.",
      exit_criteria: [
        "Roles críticos calibrados contra bolsas públicas/LinkedIn (`talent_search_jobs_and_profiles`).",
        "Candidatos evaluados con rúbrica 0-100, entrevista estructurada y work sample (`talent_rank_candidates`).",
        "Sub-nichos nuevos validados con ODI/ERRC (`niche_value_innovation`).",
      ],
      mcp_tools: [
        "talent_search_jobs_and_profiles",
        "talent_rank_candidates",
        "niche_value_innovation",
        "market_country_news_intel",
      ],
      recommended_subagent_ids: ["subagent_growth_economist_and_talent", "subagent_niche_strategist"],
    },
  ];

  const currentStageMeta =
    orderedStages.find((s) => s.stage_id === currentId) ?? orderedStages[0]!;

  const openFronts = deriveOpenFronts(observed, input);
  const openStageNumbers = new Set(
    openFronts.filter((front) => front.status === "open").map((front) => FRONT_STAGE[front.front_id]),
  );

  const stageRoadmap: StageStatusEntry[] = orderedStages.map((s) => ({
    ...s,
    status: openStageNumbers.has(s.stage_number)
      ? "current"
      : s.stage_number < currentStageMeta.stage_number
        ? "completed"
        : s.stage_number === currentStageMeta.stage_number
          ? "current"
          : "upcoming",
  }));

  const recommendedActions = currentStageMeta.mcp_tools.map((tool, index) => ({
    step: index + 1,
    mcp_tool: tool,
    reason: `Herramienta recomendada para avanzar en "${currentStageMeta.title}".`,
  }));

  const vars = {
    business_id: bizId ?? "biz_nuevo_01",
    business_name: businessName,
    country_code: countryCode,
    niche,
  };

  const prioritySubagents = ZOKRAL_SUBAGENT_BLUEPRINTS.filter((bp) =>
    currentStageMeta.recommended_subagent_ids.includes(bp.subagent_id),
  ).sort(
    (a, b) =>
      currentStageMeta.recommended_subagent_ids.indexOf(a.subagent_id) -
      currentStageMeta.recommended_subagent_ids.indexOf(b.subagent_id),
  );
  const otherSubagents = ZOKRAL_SUBAGENT_BLUEPRINTS.filter(
    (bp) => !currentStageMeta.recommended_subagent_ids.includes(bp.subagent_id),
  );

  const populatedSubagents = [...prioritySubagents, ...otherSubagents].map((bp) => ({
    ...bp,
    ready_prompt_template: renderTemplate(bp.ready_prompt_template, vars),
  }));

  return {
    status: "ok",
    business_id: bizId,
    current_stage: {
      stage_id: currentStageMeta.stage_id,
      stage_number: currentStageMeta.stage_number,
      title: currentStageMeta.title,
      confidence,
      why_you_are_here: whyHere,
    },
    observed_sqlite_signals: observed,
    missing_diagnostic_signals: missingSignals,
    stage_roadmap: stageRoadmap,
    recommended_next_actions: recommendedActions,
    open_fronts: openFronts,
    ready_to_use_subagents: populatedSubagents,
  };
}

const FRONT_STAGE: Record<OpenFront["front_id"], number> = {
  validation: 0,
  presence: 1,
  demand: 2,
  closing: 3,
  economics: 4,
  team: 5,
};

function deriveOpenFronts(
  observed: BusinessStageDiagnosisResult["observed_sqlite_signals"],
  input: DiagnoseBusinessStageInput,
): OpenFront[] {
  const priceKnown = observed?.has_offer_with_price_and_cost === true;
  const presenceKnown = observed?.has_public_presence === true || input.hasBrandAndWeb === true;
  const leads = observed?.valid_leads_count ?? (input.hasActiveTrafficOrLeads ? 1 : 0);
  const sales = observed?.verified_sales_count ?? 0;
  const salesKnown = sales > 0 || input.hasVerifiedSales === true;
  const debt = (observed?.unanswered_leads_count ?? 0) + (observed?.quoted_leads_count ?? 0);
  const team = input.teamCapacitySaturated === true;

  const fronts: OpenFront[] = [
    priceKnown
      ? {
          front_id: "validation",
          status: "clear",
          plain_title: "Saber si el precio deja ganancia",
          why: "Precio y costo de cada venta ya están anotados.",
          next_action: "Revisa el ensayo de personas y habla con clientes reales.",
        }
      : {
          front_id: "validation",
          status: "open",
          plain_title: "Saber si el precio deja ganancia",
          why: "Falta el precio o el costo. Si no lo sabes, dilo: no se inventa.",
          next_action: "Abre la guía y completa precio, costo y gasto fijo, o deja vacío lo que no sepas.",
        },
    presenceKnown
      ? {
          front_id: "presence",
          status: "clear",
          plain_title: "Que la gente te encuentre",
          why: "Hay página o ficha de Google.",
          next_action: "Puedes auditar la página cuando quieras. No bloquea las ventas.",
        }
      : {
          front_id: "presence",
          status: "open",
          plain_title: "Que la gente te encuentre",
          why: "No hay página ni ficha de Google. Con una de las dos alcanza para seguir.",
          next_action: "Anota la dirección de tu página o de tu ficha de Google.",
        },
  ];

  if (!salesKnown && leads === 0 && priceKnown && presenceKnown) {
    fronts.push({
      front_id: "demand",
      status: "open",
      plain_title: "Conseguir la primera persona interesada",
      why: "Todavía no hay nadie anotado.",
      next_action: "Cuando alguien escriba, guárdalo en el CRM. No hace falta un anuncio.",
    });
  }

  if (debt > 0 || (leads > 0 && !salesKnown)) {
    fronts.push({
      front_id: "closing",
      status: "open",
      plain_title: "Contestar y cobrar",
      why:
        debt > 0
          ? `Hay ${debt} persona(s) sin respuesta o con cotización abierta. Eso es deuda de atención, no un veto para medir la ganancia.`
          : "Hay interesados y ninguna venta con comprobante.",
      next_action: "Responde hoy. Una venta solo cuenta con factura, SINPE, POS o comprobante.",
    });
  }

  if (salesKnown) {
    fronts.push({
      front_id: "economics",
      status: "open",
      plain_title: "Saber si queda ganancia",
      why: "Ya hay ventas con comprobante. Se miden aunque alguien siga sin contestar.",
      next_action: "Calcula cuánto costó conseguirlas y cuánto quedó después de ese costo.",
    });
  }

  if (team && salesKnown) {
    fronts.push({
      front_id: "team",
      status: "open",
      plain_title: "Pedir ayuda",
      why: "La capacidad está llena y ya hay ventas reales.",
      next_action: "Define el puesto y evalúa candidatos con una prueba de trabajo, no con el currículum solo.",
    });
  }

  return fronts;
}
