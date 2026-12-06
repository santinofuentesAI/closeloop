import {
  CostEntry,
  Lead,
  RatioResult,
  Sale,
  computeRatio,
} from "../contracts/index.js";

export interface EconomicsInput {
  currency: string;
  scale: number;
  cohortMature: boolean;
  windowLabel?: string;
  leads: Lead[];
  sales: Sale[];
  costs: CostEntry[];
}

export interface EconomicsReport {
  status: "computed" | "incompatible_currency_or_scale";
  cohort_status: "mature" | "provisional";
  currency: string;
  scale: number;
  valid_unique_leads: number;
  qualified_leads: number;
  confirmed_sales_count: number;
  new_customers_count: number;
  deduplicated_cost_entries_count: number;
  ad_spend_minor: number;
  total_marketing_cost_minor: number;
  net_revenue_after_refunds_minor: number;
  variable_cost_minor: number;
  contribution_before_acquisition_minor: number;
  contribution_after_acquisition_minor: number;
  qualification_rate: RatioResult;
  cpql: RatioResult;
  close_rate: RatioResult;
  cac: RatioResult;
  attributed_roas: RatioResult;
  observed_marketing_return: RatioResult;
  missing_data_notes: string[];
  verdict_and_next_steps: {
    economic_health: "positive_contribution" | "negative_contribution" | "insufficient_data";
    decisions_allowed: boolean;
    notes: string[];
  };
}

const QUALIFIED_STATUSES = new Set<Lead["qualification_status"]>([
  "qualified",
  "quoted",
  "won",
  "lost",
]);

function emptyRatio(population: string, window: string, reason: string): RatioResult {
  return {
    status: "not_computable",
    ratio: null,
    numerator: 0,
    denominator: 0,
    population,
    window,
    reason,
  };
}

/**
 * Computes unit economics and acquisition KPIs strictly adhering to Section 12 & ET01..ET06:
 * - Excludes synthetic test leads/sales from real metrics (P5).
 * - Deduplicates CostEntry by provider_expense_key (ET03), preferring reconciled records.
 * - Rejects currency/scale mismatches (ET04).
 * - Zero denominators yield not_computable (ET02).
 * - Separates observed return from causal ROI (G15).
 */
export function calculateExperimentEconomics(
  input: EconomicsInput
): EconomicsReport {
  const windowLabel = input.windowLabel ?? "unspecified_window";
  const missingNotes: string[] = [];

  // Deduplicate CostEntry by provider_expense_key (ET03)
  const costMap = new Map<string, CostEntry>();
  for (const c of input.costs) {
    if (c.amount.currency !== input.currency || c.amount.scale !== input.scale) {
      return {
        status: "incompatible_currency_or_scale",
        cohort_status: input.cohortMature ? "mature" : "provisional",
        currency: input.currency,
        scale: input.scale,
        valid_unique_leads: 0,
        qualified_leads: 0,
        confirmed_sales_count: 0,
        new_customers_count: 0,
        deduplicated_cost_entries_count: 0,
        ad_spend_minor: 0,
        total_marketing_cost_minor: 0,
        net_revenue_after_refunds_minor: 0,
        variable_cost_minor: 0,
        contribution_before_acquisition_minor: 0,
        contribution_after_acquisition_minor: 0,
        qualification_rate: emptyRatio("leads_validos", windowLabel, "incompatible_currency"),
        cpql: emptyRatio("calificados", windowLabel, "incompatible_currency"),
        close_rate: emptyRatio("calificados", windowLabel, "incompatible_currency"),
        cac: emptyRatio("clientes_nuevos", windowLabel, "incompatible_currency"),
        attributed_roas: emptyRatio("inversion_publicitaria", windowLabel, "incompatible_currency"),
        observed_marketing_return: emptyRatio("costos_marketing", windowLabel, "incompatible_currency"),
        missing_data_notes: [
          `Moneda o escala incompatible en CostEntry:${c.id} (${c.amount.currency} vs ${input.currency}).`,
        ],
        verdict_and_next_steps: {
          economic_health: "insufficient_data",
          decisions_allowed: false,
          notes: [`Unifica moneda/escala a ${input.currency} (escala ${input.scale}) antes de evaluar retorno.`],
        },
      };
    }

    const existing = costMap.get(c.provider_expense_key);
    if (!existing || (existing.reconciliation_status !== "reconciled" && c.reconciliation_status === "reconciled")) {
      costMap.set(c.provider_expense_key, c);
    }
  }

  let adSpendMinor = 0;
  let totalMarketingCostMinor = 0;
  for (const c of costMap.values()) {
    totalMarketingCostMinor += c.amount.amount_minor;
    if (c.category === "ad_spend") {
      adSpendMinor += c.amount.amount_minor;
    }
  }

  // Filter out synthetic test sales and deduplicate by external_sale_key (ET05)
  const saleMap = new Map<string, Sale>();
  for (const s of input.sales) {
    if (s.confirmation_basis === "synthetic_test_sale") continue;

    if (
      s.net_revenue.currency !== input.currency ||
      s.net_revenue.scale !== input.scale ||
      s.refunds.currency !== input.currency ||
      s.refunds.scale !== input.scale ||
      (s.variable_cost && (s.variable_cost.currency !== input.currency || s.variable_cost.scale !== input.scale))
    ) {
      return {
        status: "incompatible_currency_or_scale",
        cohort_status: input.cohortMature ? "mature" : "provisional",
        currency: input.currency,
        scale: input.scale,
        valid_unique_leads: 0,
        qualified_leads: 0,
        confirmed_sales_count: 0,
        new_customers_count: 0,
        deduplicated_cost_entries_count: costMap.size,
        ad_spend_minor: adSpendMinor,
        total_marketing_cost_minor: totalMarketingCostMinor,
        net_revenue_after_refunds_minor: 0,
        variable_cost_minor: 0,
        contribution_before_acquisition_minor: 0,
        contribution_after_acquisition_minor: 0,
        qualification_rate: emptyRatio("leads_validos", windowLabel, "incompatible_currency"),
        cpql: emptyRatio("calificados", windowLabel, "incompatible_currency"),
        close_rate: emptyRatio("calificados", windowLabel, "incompatible_currency"),
        cac: emptyRatio("clientes_nuevos", windowLabel, "incompatible_currency"),
        attributed_roas: emptyRatio("inversion_publicitaria", windowLabel, "incompatible_currency"),
        observed_marketing_return: emptyRatio("costos_marketing", windowLabel, "incompatible_currency"),
        missing_data_notes: [`Moneda o escala incompatible en Sale:${s.id}.`],
        verdict_and_next_steps: {
          economic_health: "insufficient_data",
          decisions_allowed: false,
          notes: [`Unifica moneda/escala a ${input.currency} (escala ${input.scale}) en Sale:${s.id}.`],
        },
      };
    }

    saleMap.set(s.external_sale_key, s);
  }

  let netRevenueAfterRefundsMinor = 0;
  let variableCostMinor = 0;
  let newCustomersCount = 0;
  let missingVariableCostSales = 0;

  for (const s of saleMap.values()) {
    netRevenueAfterRefundsMinor += s.net_revenue.amount_minor - s.refunds.amount_minor;
    if (s.variable_cost !== null) {
      variableCostMinor += s.variable_cost.amount_minor;
    } else {
      missingVariableCostSales += 1;
    }
    if (s.new_customer_status === "new") {
      newCustomersCount += 1;
    }
  }

  if (missingVariableCostSales > 0) {
    missingNotes.push(
      `${missingVariableCostSales} venta(s) sin variable_cost registrado; contribución puede estar sobreestimada.`
    );
  }

  // Valid unique leads exclude test_lead, duplicate, invalid
  const validLeads = input.leads.filter(
    (l) =>
      l.dedup_status !== "test_lead" &&
      l.dedup_status !== "merged_duplicate" &&
      l.qualification_status !== "invalid" &&
      l.qualification_status !== "duplicate"
  );
  const qualifiedLeads = validLeads.filter((l) =>
    QUALIFIED_STATUSES.has(l.qualification_status)
  );

  const contributionBefore = netRevenueAfterRefundsMinor - variableCostMinor;
  const contributionAfter = contributionBefore - totalMarketingCostMinor;

  return {
    status: "computed",
    cohort_status: input.cohortMature ? "mature" : "provisional",
    currency: input.currency,
    scale: input.scale,
    valid_unique_leads: validLeads.length,
    qualified_leads: qualifiedLeads.length,
    confirmed_sales_count: saleMap.size,
    new_customers_count: newCustomersCount,
    deduplicated_cost_entries_count: costMap.size,
    ad_spend_minor: adSpendMinor,
    total_marketing_cost_minor: totalMarketingCostMinor,
    net_revenue_after_refunds_minor: netRevenueAfterRefundsMinor,
    variable_cost_minor: variableCostMinor,
    contribution_before_acquisition_minor: contributionBefore,
    contribution_after_acquisition_minor: contributionAfter,
    qualification_rate: computeRatio(
      qualifiedLeads.length,
      validLeads.length,
      "contactos_validos_unicos",
      windowLabel
    ),
    cpql: computeRatio(
      adSpendMinor,
      qualifiedLeads.length,
      "contactos_calificados",
      windowLabel
    ),
    close_rate: computeRatio(
      newCustomersCount,
      qualifiedLeads.length,
      "contactos_calificados",
      windowLabel
    ),
    cac: computeRatio(
      totalMarketingCostMinor,
      newCustomersCount,
      "clientes_nuevos_confirmados",
      windowLabel
    ),
    attributed_roas: computeRatio(
      netRevenueAfterRefundsMinor,
      adSpendMinor,
      "inversion_publicitaria",
      windowLabel
    ),
    observed_marketing_return: computeRatio(
      contributionBefore - totalMarketingCostMinor,
      totalMarketingCostMinor,
      "costos_marketing_totales",
      windowLabel
    ),
    missing_data_notes: missingNotes,
    verdict_and_next_steps: (() => {
      const notes: string[] = [];
      let health: EconomicsReport["verdict_and_next_steps"]["economic_health"] = "insufficient_data";
      const hasEnoughVolume = saleMap.size > 0 && costMap.size > 0;
      if (!hasEnoughVolume) {
        notes.push(
          "Datos insuficientes de ventas confirmadas o costos conciliados para emitir veredicto económico."
        );
      } else if (contributionAfter > 0) {
        health = "positive_contribution";
        notes.push(
          input.cohortMature
            ? `Contribución neta positiva (+${contributionAfter} minor units ${input.currency}) en cohorte madura.`
            : "Contribución provisional positiva; esperar madurez de cohorte antes de escalar presupuesto (G11)."
        );
      } else {
        health = "negative_contribution";
        notes.push(
          `Contribución después de adquisición negativa (${contributionAfter} minor units ${input.currency}): revisar CAC, tasa de cierre o costos variables antes de escalar.`
        );
      }
      if (missingNotes.length > 0) {
        notes.push(...missingNotes);
      }
      return {
        economic_health: health,
        decisions_allowed: Boolean(input.cohortMature && hasEnoughVolume && missingNotes.length === 0),
        notes,
      };
    })(),
  };
}
