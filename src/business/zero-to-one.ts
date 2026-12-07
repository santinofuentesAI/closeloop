import { onboardBusiness, OnboardingResult } from "../business/onboarding.js";
import {
  COUNTRY_MARKET_SOURCES,
  CountryMarketSourceCatalog,
  SupportedCountryCode,
} from "../market/country-intelligence.js";
import { MarketingStore } from "../workflows/store.js";

export interface ZeroToOneLaunchInput {
  workspaceId: string;
  businessId?: string;
  actor: string;
  businessName: string;
  niche: string;
  countryCode: SupportedCountryCode;
  currency: string;
  primaryChannel?: "whatsapp" | "web_form" | "dm" | "call" | "in_person";
  targetAudience: string;
  painStatement: string;
  promiseStatement: string;
  pricePerUnitMinor?: number | null;
  variableCostPerUnitMinor?: number | null;
  monthlyFixedCostMinor?: number | null;
  estimatedCacMinor?: number | null;
  monthlyProfitGoalMinor?: number | null;
  firstHiringRoles?: string[];
  persistBusinessAndOffer?: boolean;
}

export interface UnitEconomicsSnapshot {
  price_per_unit_minor: number | null;
  variable_cost_per_unit_minor: number | null;
  monthly_fixed_cost_minor: number | null;
  estimated_cac_minor: number | null;
  unit_contribution_before_acquisition_minor: number | null;
  contribution_margin_ratio: number | null;
  contribution_after_acquisition_minor: number | null;
  monthly_break_even_units: number | null;
  break_even_scenarios: {
    base_break_even_units: number | null;
    stress_price_minus_15pct_units: number | null;
    stress_var_cost_plus_20pct_units: number | null;
    units_for_monthly_profit_goal: number | null;
  };
  good_better_best_pricing_draft: {
    status: "computed" | "missing_price";
    good_entry_minor: number | null;
    better_core_recommended_minor: number | null;
    best_anchor_minor: number | null;
    anchoring_note: string;
  };
  missing_reasons: string[];
  viability_flag: "viable_positive_contribution" | "unviable_negative_margin" | "insufficient_financial_data";
}

export interface ZeroToOneLaunchPlanResult {
  status: "ok" | "invalid_input";
  business_name: string;
  country_context: CountryMarketSourceCatalog;
  unit_economics: UnitEconomicsSnapshot;
  tax_and_legal_roadmap: {
    official_portals: CountryMarketSourceCatalog["tax_and_legal_portals"];
    startup_compliance_steps: string[];
    cpa_and_legal_note: string;
  };
  market_validation_checklist: string[];
  local_conversion_and_trust_stack: string[];
  early_hiring_roadmap: Array<{
    phase: string;
    role: string;
    hiring_criteria: string;
    recommended_boards: string[];
  }>;
  week_1_to_4_sequence: Array<{
    week: string;
    objective: string;
    deliverable: string;
    go_no_go_gate: string;
  }>;
  recommended_next_mcp_tools: string[];
  persisted_onboarding?: OnboardingResult;
  missing_reason?: string;
}

/**
 * Generates an honest, localized 0-to-1 launch blueprint grounded in country sources (`COUNTRY_MARKET_SOURCES`),
 * exact unit economics without invented costs (`G02`/`G04`), market validation gates, and early hiring triggers.
 */
export function buildZeroToOneLaunchPlan(
  store: MarketingStore | null,
  input: ZeroToOneLaunchInput,
): ZeroToOneLaunchPlanResult {
  const countryCatalog = COUNTRY_MARKET_SOURCES[input.countryCode];
  if (!countryCatalog || !input.businessName.trim() || !input.niche.trim()) {
    return {
      status: "invalid_input",
      business_name: input.businessName,
      country_context: COUNTRY_MARKET_SOURCES.CR,
      unit_economics: {
        price_per_unit_minor: null,
        variable_cost_per_unit_minor: null,
        monthly_fixed_cost_minor: null,
        estimated_cac_minor: null,
        unit_contribution_before_acquisition_minor: null,
        contribution_margin_ratio: null,
        contribution_after_acquisition_minor: null,
        monthly_break_even_units: null,
        break_even_scenarios: {
          base_break_even_units: null,
          stress_price_minus_15pct_units: null,
          stress_var_cost_plus_20pct_units: null,
          units_for_monthly_profit_goal: null,
        },
        good_better_best_pricing_draft: {
          status: "missing_price",
          good_entry_minor: null,
          better_core_recommended_minor: null,
          best_anchor_minor: null,
          anchoring_note: "Falta pricePerUnitMinor para estructurar niveles Good-Better-Best (MC-98).",
        },
        missing_reasons: ["Entrada inválida: se requiere businessName, niche y countryCode soportado."],
        viability_flag: "insufficient_financial_data",
      },
      tax_and_legal_roadmap: {
        official_portals: [],
        startup_compliance_steps: [],
        cpa_and_legal_note: "Entrada inválida.",
      },
      market_validation_checklist: [],
      local_conversion_and_trust_stack: [],
      early_hiring_roadmap: [],
      week_1_to_4_sequence: [],
      recommended_next_mcp_tools: [],
      missing_reason: "Entrada inválida: revisa businessName, niche y countryCode.",
    };
  }

  const price = input.pricePerUnitMinor ?? null;
  const varCost = input.variableCostPerUnitMinor ?? null;
  const fixedCost = input.monthlyFixedCostMinor ?? null;
  const cac = input.estimatedCacMinor ?? null;
  const profitGoal = input.monthlyProfitGoalMinor ?? null;
  const missingReasons: string[] = [];

  if (price === null || price <= 0) {
    missingReasons.push("pricePerUnitMinor no provisto: imposible calcular margen ni punto de equilibrio sin precio.");
  }
  if (varCost === null || varCost < 0) {
    missingReasons.push("variableCostPerUnitMinor no provisto: imposible calcular contribución unitaria real.");
  }
  if (fixedCost === null || fixedCost < 0) {
    missingReasons.push("monthlyFixedCostMinor no provisto: no se puede calcular unidades de equilibrio mensual.");
  }
  if (cac === null || cac < 0) {
    missingReasons.push("estimatedCacMinor no provisto: contribución después de adquisición queda en null hasta validar CAC real.");
  }

  let unitContrib: number | null = null;
  let marginRatio: number | null = null;
  let contribAfterAcq: number | null = null;
  let breakEvenUnits: number | null = null;
  let stressPriceMinus15Units: number | null = null;
  let stressVarPlus20Units: number | null = null;
  let unitsForProfitGoal: number | null = null;
  let viabilityFlag: UnitEconomicsSnapshot["viability_flag"] = "insufficient_financial_data";

  if (price !== null && price > 0 && varCost !== null && varCost >= 0) {
    unitContrib = price - varCost;
    marginRatio = Number((unitContrib / price).toFixed(4));
    if (cac !== null && cac >= 0) {
      contribAfterAcq = unitContrib - cac;
    }
    if (unitContrib <= 0) {
      viabilityFlag = "unviable_negative_margin";
      missingReasons.push(
        "unitContrib <= 0: el costo variable iguala o supera el precio; imposible alcanzar equilibrio ni meta de utilidad."
      );
    } else {
      if (fixedCost !== null && fixedCost >= 0) {
        breakEvenUnits = Math.ceil(fixedCost / unitContrib);
        const stressContribPrice = Math.round(price * 0.85) - varCost;
        stressPriceMinus15Units = stressContribPrice > 0 ? Math.ceil(fixedCost / stressContribPrice) : null;
        const stressContribVar = price - Math.round(varCost * 1.2);
        stressVarPlus20Units = stressContribVar > 0 ? Math.ceil(fixedCost / stressContribVar) : null;
        if (profitGoal !== null && profitGoal >= 0) {
          if (contribAfterAcq !== null && contribAfterAcq <= 0) {
            unitsForProfitGoal = null;
            missingReasons.push(
              "contribAfterAcq <= 0: cada venta pierde dinero después de CAC; no se calcula meta de utilidad hasta corregir margen o CAC."
            );
          } else {
            const effContrib = contribAfterAcq !== null ? contribAfterAcq : unitContrib;
            unitsForProfitGoal = Math.ceil((fixedCost + profitGoal) / effContrib);
          }
        }
      }
      viabilityFlag =
        contribAfterAcq !== null && contribAfterAcq <= 0
          ? "unviable_negative_margin"
          : "viable_positive_contribution";
    }
  }

  const goodBetterBestDraft: UnitEconomicsSnapshot["good_better_best_pricing_draft"] =
    price !== null && price > 0
      ? {
          status: "computed",
          good_entry_minor: Math.round(price * 0.75),
          better_core_recommended_minor: price,
          best_anchor_minor: Math.round(price * 1.5),
          anchoring_note:
            "Borrador Good-Better-Best (MC-98): el nivel 'Better' mantiene tu ticket objetivo y 'Best' ancla valor con alcance premium/garantía extra.",
        }
      : {
          status: "missing_price",
          good_entry_minor: null,
          better_core_recommended_minor: null,
          best_anchor_minor: null,
          anchoring_note: "Falta pricePerUnitMinor para estructurar niveles Good-Better-Best (MC-98).",
        };

  const primaryChannel = input.primaryChannel ?? "whatsapp";
  const roles =
    input.firstHiringRoles && input.firstHiringRoles.length > 0
      ? input.firstHiringRoles
      : [
          `Closer / Asesor Comercial (${primaryChannel === "whatsapp" ? "WhatsApp & Llamadas" : "Pipeline Inbound"})`,
          "Operación / Entrega de Servicio (para proteger calidad mientras sube demanda)",
        ];

  const earlyHiringRoadmap = roles.map((role, idx) => ({
    phase:
      idx === 0
        ? "Trigger 1: tras primeros 5-10 clientes pagados por el fundador"
        : `Trigger ${idx + 1}: cuando la capacidad del fundador supere 70%`,
    role,
    hiring_criteria:
      "Evaluar con prueba práctica remunerada (work sample) + entrevista estructurada (MC-107). No contratar antes de validar demanda real con cobros verificables.",
    recommended_boards: ["linkedin_jobs", "linkedin_profiles", "remotive", "arbeitnow"],
  }));

  const mediaNames = countryCatalog.recommended_business_media
    .slice(0, 2)
    .map((m) => m.name)
    .join(", ");
  const paymentNames = countryCatalog.local_payment_methods.join(", ");

  const week1To4 = [
    {
      week: "Semana 1 — Validación de demanda y fuentes país",
      objective: `Validar dolor "${input.painStatement}" y demanda activa en ${countryCatalog.country_name}`,
      deliverable: `Revisar prensa económica local (${mediaNames}) + 10 entrevistas de descubrimiento con ${input.targetAudience}.`,
      go_no_go_gate: "Al menos 3 prospectos aceptan cotizar o pre-reservar sin descuentos extremos.",
    },
    {
      week: "Semana 2 — Identidad mínima viable y oferta sin fricción",
      objective: "Construir identidad visual coherente + página/flujo corto directo a cierre",
      deliverable: `Oferta "${input.promiseStatement}" con pagos locales (${paymentNames}) y canal ${primaryChannel}.`,
      go_no_go_gate: "Tasa de respuesta a primer mensaje >= 20% en prueba orgánica o tráfico semilla.",
    },
    {
      week: "Semana 3 — Experimento comercial acotado y registro en CRM propio",
      objective: "Medir CPQL real, citas calificadas y tasa de cierre en SQLite CRM",
      deliverable: "Primer cohorte de leads con atribución completa (Lead -> Qualified -> Sale con confirmation_basis).",
      go_no_go_gate:
        contribAfterAcq !== null
          ? `Contribución post-CAC positiva (> 0 ${input.currency}) sobre al menos 3 ventas confirmadas.`
          : "Validar al menos 3 ventas con comprobante de cobro para establecer CAC y margen real.",
    },
    {
      week: "Semana 4 — Sistematización y primer reclutamiento con rúbrica",
      objective: "Estandarizar SOP de entrega y activar búsqueda de primer rol crítico si la demanda sostiene",
      deliverable: "Scorecard de puesto + prueba práctica (MC-107) y comparación de candidatos por evidencia.",
      go_no_go_gate: "No contratar fijo si el punto de equilibrio mensual aún no está respaldado por pipeline verificado.",
    },
  ];

  let persistedOnboarding: OnboardingResult | undefined;
  if (input.persistBusinessAndOffer && store) {
    const bizId =
      input.businessId?.trim() ||
      `biz_${input.businessName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 24)}`;

    persistedOnboarding = onboardBusiness(store, {
      workspaceId: input.workspaceId,
      businessId: bizId,
      actor: input.actor,
      name: input.businessName,
      sector: input.niche,
      country: countryCatalog.country_code,
      timezone: countryCatalog.timezone,
      reportingCurrency: input.currency,
      commercialOwner: input.actor,
      weeklyLeadsCapacity: null,
      responseSlaMinutes: null,
      paymentMethods: countryCatalog.local_payment_methods,
      objectives: ["validar_demanda_0_a_1", "primeros_clientes_verificados"],
      typicalSalesCycleDays: null,
      websiteUrl: null,
      googleBusinessProfileUrl: null,
      brandTone: `Marca en etapa 0-a-1 en ${countryCatalog.country_name} enfocada en ${input.targetAudience}`,
      palette: ["#059669", "#022C22", "#F59E0B"],
      offer: {
        audience: input.targetAudience,
        problem: input.painStatement,
        deliverable: input.promiseStatement,
        priceAmountMinor: price,
        variableCostAmountMinor: varCost,
        missingPriceReason: price === null ? "price_per_unit_no_provisto_en_etapa_0_a_1" : undefined,
        missingCostReason: varCost === null ? "variable_cost_no_provisto_en_etapa_0_a_1" : undefined,
      },
    });
  }

  return {
    status: "ok",
    business_name: input.businessName,
    country_context: countryCatalog,
    unit_economics: {
      price_per_unit_minor: price,
      variable_cost_per_unit_minor: varCost,
      monthly_fixed_cost_minor: fixedCost,
      estimated_cac_minor: cac,
      unit_contribution_before_acquisition_minor: unitContrib,
      contribution_margin_ratio: marginRatio,
      contribution_after_acquisition_minor: contribAfterAcq,
      monthly_break_even_units: breakEvenUnits,
      break_even_scenarios: {
        base_break_even_units: breakEvenUnits,
        stress_price_minus_15pct_units: stressPriceMinus15Units,
        stress_var_cost_plus_20pct_units: stressVarPlus20Units,
        units_for_monthly_profit_goal: unitsForProfitGoal,
      },
      good_better_best_pricing_draft: goodBetterBestDraft,
      missing_reasons: missingReasons,
      viability_flag: viabilityFlag,
    },
    tax_and_legal_roadmap: {
      official_portals: countryCatalog.tax_and_legal_portals,
      startup_compliance_steps: countryCatalog.startup_compliance_steps,
      cpa_and_legal_note:
        "Usar `market_country_tax_and_laws` para revisar portales oficiales (ej. TRIBU-CR en CR, SAT en MX, ARCA en AR) y validar tasas/permisos con un CPA o abogado del país.",
    },
    market_validation_checklist: [
      `Contrastar señales macro y sectoriales en ${countryCatalog.official_stats_and_regulators.map((s) => s.name).join(" y ")}.`,
      `Monitorear noticias recientes en ${countryCatalog.recommended_business_media.map((o) => o.name).join(", ")} para detectar cambios regulatorios o de consumo.`,
      "Realizar 10 entrevistas estructuradas siguiendo The Mom Test (preguntar por gasto y fricción pasada, no opiniones hipotéticas).",
      "Exigir señal de compromiso (depósito reembolsable, agenda confirmada o carta de intención) antes de invertir en inventario o nómina.",
    ],
    local_conversion_and_trust_stack: [
      `Métodos de pago esperados en ${countryCatalog.country_name}: ${paymentNames}.`,
      ...countryCatalog.local_trust_and_compliance_notes,
      "Configurar Google Business Profile / presencia local verificable y canal rápido de atención por WhatsApp o formulario corto.",
    ],
    early_hiring_roadmap: earlyHiringRoadmap,
    week_1_to_4_sequence: week1To4,
    recommended_next_mcp_tools: [
      "market_country_tax_and_laws",
      "market_country_news_intel",
      "niche_value_innovation",
      "brand_identity_audit",
      "talent_search_jobs_and_profiles",
      "funnel_design_client",
    ],
    ...(persistedOnboarding ? { persisted_onboarding: persistedOnboarding } : {}),
  };
}
