import crypto from "node:crypto";
import {
  Business,
  CostEntry,
  Lead,
  Sale,
  nowUtc,
} from "../contracts/index.js";
import {
  COUNTRY_MARKET_SOURCES,
  SupportedCountryCode,
  fetchCountryMarketNews,
} from "../market/country-intelligence.js";
import { auditWebPresence } from "../seo/audit.js";
import { MarketingStore } from "../workflows/store.js";
import { EconomicsReport, calculateExperimentEconomics } from "./economics.js";

export interface ReconcileExpenseLineInput {
  providerExpenseKey: string;
  category: CostEntry["category"];
  amountMinor: number;
  currency: string;
  scale?: number;
  incurredAtUtc?: string;
  experimentId?: string | null;
  allocationMethod?: string;
  reconciliationStatus?: CostEntry["reconciliation_status"];
}

export interface ReconcileMarginInput {
  workspaceId: string;
  businessId: string;
  actor?: string;
  currency?: string;
  scale?: number;
  cohortMature?: boolean;
  expensesToIngest?: ReconcileExpenseLineInput[];
  fixedOperatingMonthlyMinor?: number | null;
  currentCashBalanceMinor?: number | null;
  estimatedTaxRatePct?: number | null;
}

export interface MarginAlert {
  severity: "critical" | "warning" | "ok";
  code: string;
  message: string;
}

export interface ReconcileMarginResult {
  status: "ok" | "incompatible_currency_or_scale";
  business_id: string;
  currency: string;
  scale: number;
  ingested_new_cost_entries: number;
  deduplicated_cost_entries: number;
  economics_report: EconomicsReport;
  operating_and_tax_view: {
    fixed_operating_monthly_minor: number | null;
    operating_profit_after_fixed_minor: number | null;
    estimated_tax_reserve_minor: number | null;
    tax_disclaimer: string;
    current_cash_balance_minor: number | null;
    monthly_burn_minor: number | null;
    estimated_runway_months: number | null;
    runway_missing_reason: string | null;
  };
  alerts: MarginAlert[];
}

/**
 * Ingests cost rows idempotently (O27_CostEntry / ET03), runs verifiable economics (ET01..ET06),
 * flags margin compression or negative contribution, and computes operating profit & cash runway
 * strictly without inventing missing numbers (G01, G04).
 */
export function reconcileBusinessMarginAndRunway(
  store: MarketingStore,
  input: ReconcileMarginInput
): ReconcileMarginResult {
  const actor = input.actor ?? "agent:finance_reconciler";
  const biz = store.getEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    input.businessId
  );
  const currency = input.currency?.trim() || biz?.reporting_currency || "USD";
  const scale = input.scale ?? 2;

  const existingCosts = store.listEntities<CostEntry>(
    input.workspaceId,
    input.businessId,
    "O27_CostEntry"
  );
  const existingKeys = new Set(existingCosts.map((c) => c.provider_expense_key));
  let ingestedNew = 0;
  let deduped = 0;

  for (const row of input.expensesToIngest ?? []) {
    const key = row.providerExpenseKey.trim();
    if (!key) continue;
    if (existingKeys.has(key)) {
      deduped += 1;
      continue;
    }
    const ts = nowUtc();
    store.saveEntity<CostEntry>(
      input.workspaceId,
      input.businessId,
      "O27_CostEntry",
      {
        id: `cost_${crypto.randomUUID().slice(0, 12)}`,
        workspace_id: input.workspaceId,
        schema_version: "1.0",
        created_at: ts,
        updated_at: ts,
        created_by: actor,
        business_id: input.businessId,
        experiment_id: row.experimentId ?? null,
        category: row.category,
        amount: {
          amount_minor: Math.round(row.amountMinor),
          currency: row.currency.trim() || currency,
          scale: row.scale ?? scale,
        },
        incurred_at: row.incurredAtUtc ?? ts,
        provider_expense_key: key,
        allocation_method: row.allocationMethod ?? "direct_reconciled",
        reconciliation_status: row.reconciliationStatus ?? "reconciled",
      }
    );
    existingKeys.add(key);
    ingestedNew += 1;
  }

  const leads = store.listEntities<Lead>(input.workspaceId, input.businessId, "O24_Lead");
  const sales = store.listEntities<Sale>(input.workspaceId, input.businessId, "O26_Sale");
  const costs = store.listEntities<CostEntry>(input.workspaceId, input.businessId, "O27_CostEntry");

  const economics = calculateExperimentEconomics({
    currency,
    scale,
    cohortMature: Boolean(input.cohortMature ?? false),
    windowLabel: "reconciled_ledger",
    leads,
    sales,
    costs,
  });

  const fixedOp =
    typeof input.fixedOperatingMonthlyMinor === "number"
      ? Math.round(input.fixedOperatingMonthlyMinor)
      : null;
  const operatingProfit =
    fixedOp !== null && economics.status === "computed"
      ? economics.contribution_after_acquisition_minor - fixedOp
      : null;

  const taxRate =
    typeof input.estimatedTaxRatePct === "number" && input.estimatedTaxRatePct >= 0
      ? input.estimatedTaxRatePct
      : null;
  const taxReserve =
    taxRate !== null &&
    operatingProfit !== null &&
    operatingProfit > 0
      ? Math.round(operatingProfit * (taxRate / 100))
      : null;

  const cashBal =
    typeof input.currentCashBalanceMinor === "number"
      ? Math.round(input.currentCashBalanceMinor)
      : null;
  let monthlyBurn: number | null = null;
  let runwayMonths: number | null = null;
  let runwayMissing: string | null = null;

  if (cashBal === null) {
    runwayMissing = "currentCashBalanceMinor no provisto: no se estima runway sin caja real (G04).";
  } else if (operatingProfit === null) {
    runwayMissing = "fixedOperatingMonthlyMinor faltante para calcular flujo neto mensual real.";
  } else if (operatingProfit >= 0) {
    monthlyBurn = 0;
    runwayMonths = null;
    runwayMissing = "Flujo operativo positivo: el negocio no está quemando caja en este periodo.";
  } else {
    monthlyBurn = Math.abs(operatingProfit);
    runwayMonths = Number((cashBal / monthlyBurn).toFixed(1));
  }

  const alerts: MarginAlert[] = [];
  if (economics.status !== "computed") {
    alerts.push({
      severity: "critical",
      code: "CURRENCY_OR_SCALE_MISMATCH",
      message: "Monedas o escalas incompatibles en costos/ventas (ET04). Unifica antes de decidir.",
    });
  } else {
    if (economics.contribution_after_acquisition_minor < 0) {
      alerts.push({
        severity: "critical",
        code: "NEGATIVE_CONTRIBUTION_AFTER_ACQ",
        message: `Contribución después de adquisición negativa (${economics.contribution_after_acquisition_minor} minor ${currency}). Frena aumento de pauta hasta corregir CAC o margen.`,
      });
    }
    if (operatingProfit !== null && operatingProfit < 0) {
      alerts.push({
        severity: "warning",
        code: "OPERATING_LOSS_AFTER_FIXED",
        message: `Tras costos fijos (${fixedOp}), el resultado operativo mensual es negativo (${operatingProfit} minor ${currency}).`,
      });
    }
    if (
      economics.net_revenue_after_refunds_minor > 0 &&
      economics.contribution_after_acquisition_minor >= 0
    ) {
      const marginPct =
        (economics.contribution_after_acquisition_minor /
          economics.net_revenue_after_refunds_minor) *
        100;
      if (marginPct < 15) {
        alerts.push({
          severity: "warning",
          code: "THIN_CONTRIBUTION_MARGIN",
          message: `Margen tras adquisición estrecho (${marginPct.toFixed(1)}% < 15%). Vulnerable a subidas de CPC o devoluciones.`,
        });
      }
    }
  }
  if (alerts.length === 0) {
    alerts.push({
      severity: "ok",
      code: "HEALTHY_RECONCILED_UNIT_ECONOMICS",
      message: "Conciliación sin alertas críticas; mantener disciplina de cohorte madura antes de escalar.",
    });
  }

  return {
    status: economics.status === "computed" ? "ok" : "incompatible_currency_or_scale",
    business_id: input.businessId,
    currency,
    scale,
    ingested_new_cost_entries: ingestedNew,
    deduplicated_cost_entries: deduped,
    economics_report: economics,
    operating_and_tax_view: {
      fixed_operating_monthly_minor: fixedOp,
      operating_profit_after_fixed_minor: operatingProfit,
      estimated_tax_reserve_minor: taxReserve,
      tax_disclaimer:
        "Reserva operativa referencial; validar régimen, IVA e impuesto de renta exacto con CPA local (TRIBU-CR/SAT/etc.).",
      current_cash_balance_minor: cashBal,
      monthly_burn_minor: monthlyBurn,
      estimated_runway_months: runwayMonths,
      runway_missing_reason: runwayMissing,
    },
    alerts,
  };
}

export interface OpsWatchCheckInput {
  workspaceId: string;
  businessId: string;
  actor?: string;
  checkWebsiteSeoGeo?: boolean;
  checkCountryNews?: boolean;
  staleQuoteHours?: number;
  fetchImpl?: typeof fetch;
  nowIso?: string;
}

export interface OpsWatchFinding {
  area: "speed_to_lead" | "stale_quotes" | "economics" | "seo_geo" | "country_market";
  severity: "critical" | "warning" | "ok" | "skipped";
  summary: string;
}

export interface ZokralOpsWatchResult {
  checked_at_utc: string;
  business_id: string;
  overall_health: "action_required" | "attention_needed" | "healthy";
  findings: OpsWatchFinding[];
  recommended_next_mcp_tools: string[];
}

/**
 * Automated operational monitor ("zokral watch") scanning CRM SLA breaches, stale quotes,
 * economic maturity, and optional live SEO/GEO & country market RSS checks (G01, G11).
 */
export async function runZokralOpsWatch(
  store: MarketingStore,
  input: OpsWatchCheckInput
): Promise<ZokralOpsWatchResult> {
  const checkedAt = input.nowIso ?? nowUtc();
  const nowMs = Date.parse(checkedAt);
  const findings: OpsWatchFinding[] = [];
  const nextTools = new Set<string>();

  const biz = store.getEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    input.businessId
  );
  const leads = store.listEntities<Lead>(input.workspaceId, input.businessId, "O24_Lead");
  const sales = store.listEntities<Sale>(input.workspaceId, input.businessId, "O26_Sale");
  const costs = store.listEntities<CostEntry>(input.workspaceId, input.businessId, "O27_CostEntry");

  const slaMins =
    typeof biz?.capacity?.response_sla_minutes === "number"
      ? biz.capacity.response_sla_minutes
      : 5;
  const staleQuoteHours = input.staleQuoteHours ?? 48;

  const overdueReceived = leads.filter((l) => {
    if (l.qualification_status !== "received") return false;
    return (nowMs - Date.parse(l.received_at)) / 60_000 > slaMins;
  });
  if (overdueReceived.length > 0) {
    findings.push({
      area: "speed_to_lead",
      severity: "critical",
      summary: `${overdueReceived.length} lead(s) en estado 'received' excedieron el SLA de ${slaMins} min.`,
    });
    nextTools.add("sales_diagnose_closing");
  } else {
    findings.push({
      area: "speed_to_lead",
      severity: "ok",
      summary: `Sin leads vencidos fuera del SLA (${slaMins} min).`,
    });
  }

  const paidLeadIds = new Set(sales.flatMap((s) => s.lead_ids));
  const staleQuotes = leads.filter((l) => {
    if (l.qualification_status !== "quoted" || paidLeadIds.has(l.id)) return false;
    return (nowMs - Date.parse(l.updated_at)) / 3_600_000 >= staleQuoteHours;
  });
  if (staleQuotes.length > 0) {
    findings.push({
      area: "stale_quotes",
      severity: "warning",
      summary: `${staleQuotes.length} cotización(es) llevan >= ${staleQuoteHours}h sin cobro.`,
    });
    nextTools.add("collections_audit_and_nudge");
  } else {
    findings.push({
      area: "stale_quotes",
      severity: "ok",
      summary: "Sin cotizaciones estancadas por encima del umbral.",
    });
  }

  const currency = biz?.reporting_currency ?? "USD";
  const econ = calculateExperimentEconomics({
    currency,
    scale: 2,
    cohortMature: false,
    windowLabel: "ops_watch",
    leads,
    sales,
    costs,
  });
  if (econ.verdict_and_next_steps.economic_health === "negative_contribution") {
    findings.push({
      area: "economics",
      severity: "critical",
      summary: `Contribución neta negativa (${econ.contribution_after_acquisition_minor} minor ${currency}).`,
    });
    nextTools.add("finance_reconcile_margin_watch");
  } else if (econ.verdict_and_next_steps.economic_health === "insufficient_data") {
    findings.push({
      area: "economics",
      severity: "warning",
      summary: "Faltan costos o ventas verificadas para calcular retorno económico real.",
    });
    nextTools.add("finance_reconcile_margin_watch");
  } else {
    findings.push({
      area: "economics",
      severity: "ok",
      summary: `Contribución positiva observada (+${econ.contribution_after_acquisition_minor} minor ${currency}).`,
    });
  }

  const webUrl =
    typeof biz?.digital_presence?.website_url === "string"
      ? biz.digital_presence.website_url
      : null;
  if (input.checkWebsiteSeoGeo && webUrl) {
    const seo = await auditWebPresence(store, {
      workspaceId: input.workspaceId,
      businessId: input.businessId,
      actor: input.actor ?? "agent:ops_watch",
      url: webUrl,
      fetchImpl: input.fetchImpl,
    });
    const blockedAi = seo.crawlers.bots.some(
      (b) => b.role === "ai_search_retrieval" && b.decision === "disallowed"
    );
    if (seo.indexable === false || blockedAi) {
      findings.push({
        area: "seo_geo",
        severity: "critical",
        summary: `Alerta SEO/GEO en ${webUrl}: indexable=${String(seo.indexable)}, ai_search_blocked=${String(blockedAi)}.`,
      });
      nextTools.add("seo_geo_audit");
    } else {
      findings.push({
        area: "seo_geo",
        severity: "ok",
        summary: `Web ${webUrl} indexable con score ${seo.score ?? "n/a"}.`,
      });
    }
  } else {
    findings.push({
      area: "seo_geo",
      severity: "skipped",
      summary: webUrl
        ? "Chequeo SEO/GEO omitido (activar checkWebsiteSeoGeo: true)."
        : "Sin website_url registrada en O01_Business.",
    });
  }

  const countryCode =
    biz?.country && biz.country in COUNTRY_MARKET_SOURCES
      ? (biz.country as SupportedCountryCode)
      : null;
  if (input.checkCountryNews && countryCode) {
    const news = await fetchCountryMarketNews(store, {
      workspaceId: input.workspaceId,
      businessId: input.businessId,
      actor: input.actor ?? "agent:ops_watch",
      country: countryCode,
      topicQuery: biz?.sector ?? "impuestos pymes",
      limit: 3,
      fetchImpl: input.fetchImpl,
    });
    findings.push({
      area: "country_market",
      severity: news.status === "ok" ? "ok" : "warning",
      summary:
        news.status === "ok"
          ? `${news.items_count} noticias recientes de ${news.country_catalog.country_name} (${news.signal_themes.map((t) => t.theme).join(", ") || "general"}).`
          : `RSS país ${countryCode}: ${news.missing_reason}`,
    });
  }

  const hasCritical = findings.some((f) => f.severity === "critical");
  const hasWarning = findings.some((f) => f.severity === "warning");

  return {
    checked_at_utc: checkedAt,
    business_id: input.businessId,
    overall_health: hasCritical
      ? "action_required"
      : hasWarning
      ? "attention_needed"
      : "healthy",
    findings,
    recommended_next_mcp_tools: [...nextTools],
  };
}
