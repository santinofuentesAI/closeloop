import crypto from "node:crypto";
import {
  Business,
  Experiment,
  Offer,
  nowUtc,
} from "../contracts/index.js";
import { MarketingStore } from "../workflows/store.js";

export type OutcomeEvidenceSource =
  | "customer_interviews"
  | "reviews_and_reddit"
  | "crm_loss_notes"
  | "internal_hypothesis";

export interface NicheOutcomeInput {
  outcome_id: string;
  job_step: string;
  desired_outcome: string;
  importance: number; // 0..10
  current_satisfaction: number; // 0..10
  evidence_source: OutcomeEvidenceSource;
  competitor_weakness_note?: string;
}

export type OpportunityClassification =
  | "underserved_breakout"
  | "underserved_moderate"
  | "appropriately_served"
  | "overserved_cut_cost";

export interface ScoredNicheOutcome extends NicheOutcomeInput {
  opportunity_score: number;
  classification: OpportunityClassification;
  needs_customer_validation: boolean;
}

export interface ErrcMatrixInput {
  eliminate: string[];
  reduce: string[];
  raise: string[];
  create: string[];
}

export interface BuildValueInnovationInput {
  workspaceId: string;
  businessId: string;
  actor: string;
  targetSubNiche: string;
  outcomes: NicheOutcomeInput[];
  errc: ErrcMatrixInput;
  proposedWinningValueHook: string;
  maxBudgetFractionOfMargin?: number; // default 5x single-sale margin or explicit budget
  explicitExperimentBudgetMinor?: number | null;
  saveExperimentDraft?: boolean;
}

export interface ValueInnovationBlueprint {
  status: "ready" | "missing_critical_economics" | "business_not_onboarded" | "invalid_input";
  missing_reason: string;
  business_id: string;
  target_sub_niche: string;
  winning_value_thesis: {
    proposed_hook: string;
    top_underserved_outcomes: ScoredNicheOutcome[];
    overserved_cost_cut_candidates: ScoredNicheOutcome[];
    evidence_honesty_warnings: string[];
  };
  errc_matrix: ErrcMatrixInput & {
    is_balanced: boolean;
    balance_warnings: string[];
  };
  risk_bounded_experiment_spec: {
    can_launch_paid_test: boolean;
    missing_reason: string;
    recommended_max_budget_minor: number | null;
    currency: string | null;
    hypothesis: string;
    control_vs_innovator_variants: Array<Record<string, unknown>>;
    stop_rules: string[];
    persisted_experiment: Experiment | null;
  };
  positioning_statement_draft: string;
  validation_interview_questions: string[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Scores desired customer outcomes using Anthony Ulwick's Outcome-Driven Innovation (ODI) formula:
 * Opportunity = Importance + max(Importance - Satisfaction, 0) on a 0..10 scale.
 * Explicitly flags internal hypotheses that lack real customer evidence (G03).
 */
export function scoreNicheOpportunities(outcomes: NicheOutcomeInput[]): ScoredNicheOutcome[] {
  if (outcomes.length === 0) {
    throw new Error("Debe proporcionar al menos un resultado deseado (outcome) para evaluar oportunidades.");
  }

  const scored: ScoredNicheOutcome[] = outcomes.map((o) => {
    if (
      !Number.isFinite(o.importance) ||
      o.importance < 0 ||
      o.importance > 10 ||
      !Number.isFinite(o.current_satisfaction) ||
      o.current_satisfaction < 0 ||
      o.current_satisfaction > 10
    ) {
      throw new Error(
        `Outcome "${o.outcome_id}" fuera de rango: importance y current_satisfaction deben estar entre 0 y 10.`
      );
    }

    const opp = round2(o.importance + Math.max(o.importance - o.current_satisfaction, 0));

    let classification: OpportunityClassification;
    if (o.importance >= 7 && opp >= 12) {
      classification = "underserved_breakout";
    } else if (o.importance >= 5 && opp >= 8) {
      classification = "underserved_moderate";
    } else if (o.importance < 5 || o.current_satisfaction > o.importance + 1.5) {
      classification = "overserved_cut_cost";
    } else {
      classification = "appropriately_served";
    }

    return {
      ...o,
      opportunity_score: opp,
      classification,
      needs_customer_validation: o.evidence_source === "internal_hypothesis",
    };
  });

  return scored.sort((a, b) => b.opportunity_score - a.opportunity_score);
}

/**
 * Converts niche research (ODI underserved outcomes) and Blue Ocean ERRC Value Innovation
 * into a differentiation thesis and a risk-bounded O15 experiment draft (MC-103..MC-105).
 */
export function buildValueInnovationBlueprint(
  store: MarketingStore,
  input: BuildValueInnovationInput
): ValueInnovationBlueprint {
  const business = store.getEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    input.businessId
  );

  if (!business) {
    return {
      status: "business_not_onboarded",
      missing_reason: `Negocio ${input.businessId} no existe en workspace ${input.workspaceId}.`,
      business_id: input.businessId,
      target_sub_niche: input.targetSubNiche,
      winning_value_thesis: {
        proposed_hook: input.proposedWinningValueHook,
        top_underserved_outcomes: [],
        overserved_cost_cut_candidates: [],
        evidence_honesty_warnings: [],
      },
      errc_matrix: { ...input.errc, is_balanced: false, balance_warnings: [] },
      risk_bounded_experiment_spec: {
        can_launch_paid_test: false,
        missing_reason: "business_not_onboarded",
        recommended_max_budget_minor: null,
        currency: null,
        hypothesis: "",
        control_vs_innovator_variants: [],
        stop_rules: [],
        persisted_experiment: null,
      },
      positioning_statement_draft: "",
      validation_interview_questions: [],
    };
  }

  let scored: ScoredNicheOutcome[];
  try {
    scored = scoreNicheOpportunities(input.outcomes);
  } catch (err) {
    return {
      status: "invalid_input",
      missing_reason: err instanceof Error ? err.message : "Outcomes inválidos",
      business_id: input.businessId,
      target_sub_niche: input.targetSubNiche,
      winning_value_thesis: {
        proposed_hook: input.proposedWinningValueHook,
        top_underserved_outcomes: [],
        overserved_cost_cut_candidates: [],
        evidence_honesty_warnings: [],
      },
      errc_matrix: { ...input.errc, is_balanced: false, balance_warnings: [] },
      risk_bounded_experiment_spec: {
        can_launch_paid_test: false,
        missing_reason: "invalid_input",
        recommended_max_budget_minor: null,
        currency: null,
        hypothesis: "",
        control_vs_innovator_variants: [],
        stop_rules: [],
        persisted_experiment: null,
      },
      positioning_statement_draft: "",
      validation_interview_questions: [],
    };
  }

  const topUnderserved = scored.filter(
    (s) => s.classification === "underserved_breakout" || s.classification === "underserved_moderate"
  );
  const overservedCut = scored.filter((s) => s.classification === "overserved_cut_cost");

  const honestyWarnings: string[] = [];
  const hypothesisOnlyCount = topUnderserved.filter((o) => o.needs_customer_validation).length;
  if (topUnderserved.length === 0) {
    honestyWarnings.push(
      "No se detectaron oportunidades claras (Importance >= 5 y Opportunity >= 8): innovar sobre resultados poco importantes genera novedad sin demanda (CF-35)."
    );
  } else if (hypothesisOnlyCount === topUnderserved.length) {
    honestyWarnings.push(
      "Todas las oportunidades principales provienen de hipótesis internas (internal_hypothesis): validarlas en campo con reseñas, Reddit, CRM o entrevistas antes de escalar (G03, CF-35)."
    );
  }

  // Evaluate ERRC balance (Kim & Mauborgne: reduce/eliminate lowers cost, raise/create lifts value)
  const balanceWarnings: string[] = [];
  if (input.errc.eliminate.length === 0 && input.errc.reduce.length === 0) {
    balanceWarnings.push(
      "Matriz ERRC sin elementos en Eliminar/Reducir: agregar valor sin recortar fricciones o costos innecesarios erosiona el margen (MC-104)."
    );
  }
  if (input.errc.raise.length === 0 && input.errc.create.length === 0) {
    balanceWarnings.push(
      "Matriz ERRC sin elementos en Elevar/Crear: sin un diferencial claro en valor percibido el negocio cae en guerra de precios (CF-34)."
    );
  }
  const isErrcBalanced = balanceWarnings.length === 0;

  // Economics & risk-bounded O15 Experiment spec
  const offers = store.listEntities<Offer>(input.workspaceId, input.businessId, "O03_Offer");
  const activeOffer =
    offers.find((o) => o.approval_status === "approved") ?? offers[offers.length - 1] ?? null;

  const price = activeOffer?.price_basis ?? null;
  const varCost = activeOffer?.variable_cost_basis ?? null;

  let canLaunchPaidTest = false;
  let expMissingReason = "";
  let recommendedMaxBudgetMinor: number | null = null;
  const currency = price?.currency ?? business.reporting_currency;
  const scale = price?.scale ?? 2;

  if (!activeOffer || !price || !varCost) {
    expMissingReason =
      "Falta precio o costo variable en O03_Offer para acotar el presupuesto de riesgo del experimento (G04, MC-105).";
  } else if (price.currency !== varCost.currency || price.scale !== varCost.scale) {
    expMissingReason = "Moneda o escala incompatible entre precio y costo variable en O03_Offer (ET04).";
  } else {
    const unitMargin = price.amount_minor - varCost.amount_minor;
    if (unitMargin <= 0) {
      expMissingReason = "Margen unitario <= 0: no lanzar experimento pago hasta corregir precio/costos (MC-102).";
    } else {
      canLaunchPaidTest = true;
      const multiplier =
        input.maxBudgetFractionOfMargin !== undefined && input.maxBudgetFractionOfMargin > 0
          ? input.maxBudgetFractionOfMargin
          : 3; // Default bounded risk: up to 3x single-sale contribution margin for initial A/B test
      const computedCap = Math.floor(unitMargin * multiplier);
      recommendedMaxBudgetMinor =
        input.explicitExperimentBudgetMinor !== undefined &&
        input.explicitExperimentBudgetMinor !== null &&
        input.explicitExperimentBudgetMinor > 0
          ? Math.min(input.explicitExperimentBudgetMinor, computedCap)
          : computedCap;
    }
  }

  const topOutcomeText = topUnderserved[0]
    ? `${topUnderserved[0].desired_outcome} (ODI ${topUnderserved[0].opportunity_score})`
    : "diferencial ERRC propuesto";
  const hypothesis = `En el sub-nicho "${input.targetSubNiche}", enfocar la oferta en "${input.proposedWinningValueHook}" atacando "${topOutcomeText}" mejorará CPQL y contribución neta frente al mensaje estándar del mercado (MC-103..MC-105).`;

  const variants: Array<Record<string, unknown>> = [
    {
      variant_id: "var_control_market_norm",
      role: "control",
      description: "Mensaje y oferta convencional actual del negocio/categoría.",
    },
    {
      variant_id: "var_value_innovation_errc",
      role: "challenger",
      winning_hook: input.proposedWinningValueHook,
      errc_raise_create: [...input.errc.raise, ...input.errc.create],
      errc_eliminate_reduce: [...input.errc.eliminate, ...input.errc.reduce],
    },
  ];

  const stopRules = [
    "Detener variante challenger si tras agotar presupuesto acotado el CPQL supera en >35% al control sin mejora en calificación.",
    "Detener inmediatamente si reclamos o tasa de no-calificados superan capacidad semanal de atención (O01).",
    "No declarar ganador por Hook Rate/likes: decidir solo por CPQL, tasa de cierre y contribución neta (G11).",
  ];

  let persistedExperiment: Experiment | null = null;
  if (input.saveExperimentDraft && activeOffer && canLaunchPaidTest && recommendedMaxBudgetMinor !== null) {
    const ts = nowUtc();
    const endAt = new Date(Date.parse(ts) + 14 * 86400000).toISOString().replace(/\.\d{3}Z$/, "Z");
    persistedExperiment = store.saveEntity<Experiment>(
      input.workspaceId,
      input.businessId,
      "O15_Experiment",
      {
        id: `exp_${crypto.randomUUID().slice(0, 12)}`,
        workspace_id: input.workspaceId,
        schema_version: "1.0",
        created_at: ts,
        updated_at: ts,
        created_by: input.actor,
        business_id: input.businessId,
        hypothesis,
        claim_ids: ["MC-103", "MC-104", "MC-105"],
        offer_id: activeOffer.id,
        audience: input.targetSubNiche,
        variants,
        assignment_method: "ab_concept_split_bounded_budget",
        primary_metric_id: "cpql_and_contribution_after_acquisition",
        diagnostic_metric_ids: ["hook_rate_3s", "sends_per_reach", "qualification_rate"],
        budget: {
          amount_minor: recommendedMaxBudgetMinor,
          currency,
          scale,
        },
        window: {
          start_at: ts,
          end_at: endAt,
        },
        maturity_rule: "Wait typical_sales_cycle_days before final economic verdict",
        stop_rules: stopRules,
        status: "draft",
      }
    );
  }

  return {
    status: canLaunchPaidTest ? "ready" : "missing_critical_economics",
    missing_reason: expMissingReason,
    business_id: input.businessId,
    target_sub_niche: input.targetSubNiche,
    winning_value_thesis: {
      proposed_hook: input.proposedWinningValueHook,
      top_underserved_outcomes: topUnderserved,
      overserved_cost_cut_candidates: overservedCut,
      evidence_honesty_warnings: honestyWarnings,
    },
    errc_matrix: {
      ...input.errc,
      is_balanced: isErrcBalanced,
      balance_warnings: balanceWarnings,
    },
    risk_bounded_experiment_spec: {
      can_launch_paid_test: canLaunchPaidTest,
      missing_reason: expMissingReason,
      recommended_max_budget_minor: recommendedMaxBudgetMinor,
      currency,
      hypothesis,
      control_vs_innovator_variants: variants,
      stop_rules: stopRules,
      persisted_experiment: persistedExperiment,
    },
    positioning_statement_draft: `Para ${input.targetSubNiche} que necesitan "${topUnderserved[0]?.desired_outcome ?? "resolver su trabajo prioritario"}", ${business.name} ofrece "${input.proposedWinningValueHook}"${input.errc.create.length > 0 ? ` combinando ${input.errc.create.slice(0, 2).join(" y ")}` : ""}${input.errc.eliminate.length > 0 ? ` sin ${input.errc.eliminate.slice(0, 2).join(" ni ")}` : ""}.`,
    validation_interview_questions: [
      `¿Cómo intentaste resolver "${topUnderserved[0]?.desired_outcome ?? input.targetSubNiche}" en los últimos 30 días y cuánto te costó en tiempo o dinero?`,
      `Si elimináramos "${input.errc.eliminate[0] ?? "la fricción principal actual"}", ¿qué criterio concreto necesitarías ver para cambiar de proveedor hoy?`,
      "Antes de comprar nuestra última solución en este nicho, ¿qué fue lo que casi te hace desistir en la cotización?",
    ],
  };
}
