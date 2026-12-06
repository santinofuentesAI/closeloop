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
  missing_reasons: string[];
  viability_flag: "viable_positive_contribution" | "unviable_negative_margin" | "insufficient_financial_data";
}

export interface ZeroToOneLaunchPlanResult {
  status: "ok" | "invalid_input";
  business_name: string;
  country_context: CountryMarketSourceCatalog;
  unit_economics: UnitEconomicsSnapshot;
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
        missing_reasons: ["Entrada inválida: se requiere businessName, niche y countryCode soportado."],
        viability_flag: "insufficient_financial_data",
      },
      market_validation_checklist: [],
      local_conversion_and_trust_stack: [],
      early_hiring_roadmap: [],
      week_1_to_4_sequence: [],
      missing_reason: "Entrada inválida: revisa businessName, niche y countryCode.",
    };
  }

  const price = input.pricePerUnitMinor ?? null;
  const varCost = input.variableCostPerUnitMinor ?? null;
  const fixedCost = input.monthlyFixedCostMinor ?? null;
  const cac = input.estimatedCacMinor ?? null;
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
  let viabilityFlag: UnitEconomicsSnapshot["viability_flag"] = "insufficient_financial_data";

  if (price !== null && price > 0 && varCost !== null && varCost >= 0) {
    unitContrib = price - varCost;
    marginRatio = Number((unitContrib / price).toFixed(4));
    if (cac !== null && cac >= 0) {
      contribAfterAcq = unitContrib - cac;
    }
    if (unitContrib <= 0) {
      viabilityFlag = "unviable_negative_margin";
    } else {
      if (fixedCost !== null && fixedCost >= 0) {
        breakEvenUnits = Math.ceil(fixedCost / unitContrib);
      }
      viabilityFlag =
        contribAfterAcq !== null && contribAfterAcq <= 0
          ? "unviable_negative_margin"
          : "viable_positive_contribution";
    }
  }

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
      missing_reasons: missingReasons,
      viability_flag: viabilityFlag,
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
    ...(persistedOnboarding ? { persisted_onboarding: persistedOnboarding } : {}),
  };
}
