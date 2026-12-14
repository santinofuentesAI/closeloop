import { Business, CostEntry, Sale } from "../contracts/index.js";
import { MarketingStore } from "../workflows/store.js";

export interface BankCsvReconcileInput {
  workspaceId: string;
  businessId: string;
  csvContent: string;
  currency?: string;
  purchaseOrderLines?: Array<{
    sku: string;
    orderedQty: number;
    expectedUnitCostMinor: number;
    currentStockUnits?: number | null;
    dailySalesVelocity?: number | null;
    leadTimeDays?: number | null;
  }>;
  supplierInvoiceLines?: Array<{
    sku: string;
    invoicedQty: number;
    invoicedUnitCostMinor: number;
  }>;
}

export interface BankFeedRow {
  date: string;
  description: string;
  amount_minor: number;
  currency: string;
  reference: string;
}

export interface ProcurementVarianceFinding {
  sku: string;
  variance_type: "unit_price_hike" | "quantity_overbilled" | "low_stock_reorder";
  severity: "critical" | "warning";
  detail: string;
}

export interface BankAndProcurementReconcileResult {
  status: "ok" | "invalid_csv";
  business_id: string;
  currency: string;
  parsed_bank_rows_count: number;
  matched_sales_deposits: Array<{ reference: string; amount_minor: number; sale_id: string }>;
  unmatched_bank_deposits: BankFeedRow[];
  matched_cost_outflows: Array<{ reference: string; amount_minor: number; cost_entry_id: string }>;
  unreconciled_bank_outflows: BankFeedRow[];
  procurement_findings: ProcurementVarianceFinding[];
  missing_reason: string;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i] ?? "";
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

/**
 * Parses bank/card CSV feeds (positive = deposit, negative = outflow), reconciles against
 * O26_Sale and O27_CostEntry in SQLite (G01), and runs 3-way procurement variance + stock reorder checks.
 */
export function reconcileBankCsvAndProcurement(
  store: MarketingStore,
  input: BankCsvReconcileInput
): BankAndProcurementReconcileResult {
  const biz = store.getEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    input.businessId
  );
  const currency = input.currency?.trim() || biz?.reporting_currency || "USD";

  const lines = input.csvContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return {
      status: "invalid_csv",
      business_id: input.businessId,
      currency,
      parsed_bank_rows_count: 0,
      matched_sales_deposits: [],
      unmatched_bank_deposits: [],
      matched_cost_outflows: [],
      unreconciled_bank_outflows: [],
      procurement_findings: [],
      missing_reason: "csvContent requiere encabezado y al menos 1 fila (date,description,amount_minor,currency,reference).",
    };
  }

  const header = splitCsvLine(lines[0] ?? "").map((h) => h.toLowerCase());
  const idxDate = header.indexOf("date");
  const idxDesc = header.indexOf("description");
  const idxAmt = header.indexOf("amount_minor");
  const idxCur = header.indexOf("currency");
  const idxRef = header.indexOf("reference");
  if (idxAmt < 0) {
    return {
      status: "invalid_csv",
      business_id: input.businessId,
      currency,
      parsed_bank_rows_count: 0,
      matched_sales_deposits: [],
      unmatched_bank_deposits: [],
      matched_cost_outflows: [],
      unreconciled_bank_outflows: [],
      procurement_findings: [],
      missing_reason: "Columna obligatoria 'amount_minor' faltante en encabezado CSV.",
    };
  }

  const rows: BankFeedRow[] = [];
  for (const line of lines.slice(1)) {
    const cols = splitCsvLine(line);
    const amt = Number(cols[idxAmt] ?? "");
    if (!Number.isFinite(amt) || !Number.isInteger(amt) || amt === 0) continue;
    rows.push({
      date: (idxDate >= 0 ? cols[idxDate] : "") || "unknown_date",
      description: (idxDesc >= 0 ? cols[idxDesc] : "") || "Movimiento sin detalle",
      amount_minor: amt,
      currency: ((idxCur >= 0 ? cols[idxCur] : "") || currency).toUpperCase(),
      reference: (idxRef >= 0 ? cols[idxRef] : "") || "",
    });
  }

  const sales = store.listEntities<Sale>(input.workspaceId, input.businessId, "O26_Sale");
  const costs = store.listEntities<CostEntry>(input.workspaceId, input.businessId, "O27_CostEntry");

  const matchedDeposits: BankAndProcurementReconcileResult["matched_sales_deposits"] = [];
  const unmatchedDeposits: BankFeedRow[] = [];
  const matchedOutflows: BankAndProcurementReconcileResult["matched_cost_outflows"] = [];
  const unreconciledOutflows: BankFeedRow[] = [];

  for (const row of rows) {
    if (row.amount_minor > 0) {
      const match = sales.find(
        (s) =>
          s.confirmation_basis !== "synthetic_test_sale" &&
          s.net_revenue.currency === row.currency &&
          ((row.reference && s.external_sale_key === row.reference) ||
            s.net_revenue.amount_minor === row.amount_minor)
      );
      if (match) {
        matchedDeposits.push({
          reference: row.reference || match.external_sale_key,
          amount_minor: row.amount_minor,
          sale_id: match.id,
        });
      } else {
        unmatchedDeposits.push(row);
      }
    } else {
      const absAmt = Math.abs(row.amount_minor);
      const match = costs.find(
        (c) =>
          c.amount.currency === row.currency &&
          ((row.reference && c.provider_expense_key === row.reference) ||
            c.amount.amount_minor === absAmt)
      );
      if (match) {
        matchedOutflows.push({
          reference: row.reference || match.provider_expense_key,
          amount_minor: absAmt,
          cost_entry_id: match.id,
        });
      } else {
        unreconciledOutflows.push(row);
      }
    }
  }

  // 3-Way Procurement Check & Reorder Alert
  const procurementFindings: ProcurementVarianceFinding[] = [];
  const invoiceMap = new Map(
    (input.supplierInvoiceLines ?? []).map((inv) => [inv.sku.trim(), inv])
  );
  for (const po of input.purchaseOrderLines ?? []) {
    const sku = po.sku.trim();
    const inv = invoiceMap.get(sku);
    if (inv) {
      if (inv.invoicedUnitCostMinor > po.expectedUnitCostMinor) {
        const hikePct = (
          ((inv.invoicedUnitCostMinor - po.expectedUnitCostMinor) / po.expectedUnitCostMinor) *
          100
        ).toFixed(1);
        procurementFindings.push({
          sku,
          variance_type: "unit_price_hike",
          severity: Number(hikePct) >= 10 ? "critical" : "warning",
          detail: `Proveedor facturó SKU '${sku}' a ${inv.invoicedUnitCostMinor} vs OC ${po.expectedUnitCostMinor} (+${hikePct}%).`,
        });
      }
      if (inv.invoicedQty > po.orderedQty) {
        procurementFindings.push({
          sku,
          variance_type: "quantity_overbilled",
          severity: "critical",
          detail: `SKU '${sku}' facturado por ${inv.invoicedQty} unidades vs ${po.orderedQty} ordenadas.`,
        });
      }
    }
    if (
      typeof po.currentStockUnits === "number" &&
      typeof po.dailySalesVelocity === "number" &&
      po.dailySalesVelocity > 0
    ) {
      const daysLeft = po.currentStockUnits / po.dailySalesVelocity;
      const leadDays = po.leadTimeDays ?? 7;
      if (daysLeft <= leadDays + 3) {
        procurementFindings.push({
          sku,
          variance_type: "low_stock_reorder",
          severity: daysLeft <= leadDays ? "critical" : "warning",
          detail: `Stock de '${sku}' alcanza para ${daysLeft.toFixed(1)} días (lead time ${leadDays} días). Sugerir orden de compra.`,
        });
      }
    }
  }

  return {
    status: "ok",
    business_id: input.businessId,
    currency,
    parsed_bank_rows_count: rows.length,
    matched_sales_deposits: matchedDeposits,
    unmatched_bank_deposits: unmatchedDeposits,
    matched_cost_outflows: matchedOutflows,
    unreconciled_bank_outflows: unreconciledOutflows,
    procurement_findings: procurementFindings,
    missing_reason: "",
  };
}
