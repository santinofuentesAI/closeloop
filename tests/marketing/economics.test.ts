import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateExperimentEconomics } from "../../src/metrics/economics.js";
import { CostEntry, Lead, Sale } from "../../src/contracts/index.js";

const BASE = {
  workspace_id: "ws_1",
  business_id: "biz_cr",
  schema_version: "1.0",
  created_at: "2026-12-01T12:00:00Z",
  updated_at: "2026-12-01T12:00:00Z",
  created_by: "user:santino",
};

function makeLead(id: string, status: Lead["qualification_status"], dedup: Lead["dedup_status"] = "unique"): Lead {
  return {
    ...BASE,
    id,
    provider_lead_id: `ext_${id}`,
    contact_reference: `private://c/${id}`,
    received_at: "2026-12-01T12:00:00Z",
    source_ids: ["meta"],
    campaign_ids: ["camp_1"],
    consent_basis: "inbound_whatsapp",
    dedup_status: dedup,
    qualification_status: status,
    owner: "agent:crm",
  };
}

describe("Experiment Economics & KPIs (ET01..ET06 / Section 12.2 & 12.4)", () => {
  it("ET01: matches synthetic control example (100k ad spend, 300k revenue, 240k var cost, 20k other -> -60k contrib, ROAS 3, -50% observed return)", () => {
    const leads = [
      makeLead("l1", "qualified"),
      makeLead("l2", "won"),
    ];
    const sales: Sale[] = [
      {
        ...BASE,
        id: "sale_1",
        lead_ids: ["l2"],
        external_sale_key: "inv_1",
        new_customer_status: "new",
        confirmed_at: "2026-12-10T12:00:00Z",
        confirmation_basis: "crm_human_confirmed_invoice",
        net_revenue: { amount_minor: 30000000, currency: "CRC", scale: 2 },
        variable_cost: { amount_minor: 24000000, currency: "CRC", scale: 2 },
        refunds: { amount_minor: 0, currency: "CRC", scale: 2 },
        attribution_records: [{ platform: "meta", credit: 1 }],
      },
    ];
    const costs: CostEntry[] = [
      {
        ...BASE,
        id: "c1",
        experiment_id: "exp_1",
        category: "ad_spend",
        amount: { amount_minor: 10000000, currency: "CRC", scale: 2 },
        incurred_at: "2026-12-02T00:00:00Z",
        provider_expense_key: "meta_ad_spend_w1",
        allocation_method: "direct",
        reconciliation_status: "reconciled",
      },
      {
        ...BASE,
        id: "c2",
        experiment_id: "exp_1",
        category: "media_production",
        amount: { amount_minor: 2000000, currency: "CRC", scale: 2 },
        incurred_at: "2026-12-02T00:00:00Z",
        provider_expense_key: "prod_w1",
        allocation_method: "direct",
        reconciliation_status: "reconciled",
      },
    ];

    const res = calculateExperimentEconomics({
      currency: "CRC",
      scale: 2,
      cohortMature: true,
      leads,
      sales,
      costs,
    });

    assert.equal(res.status, "computed");
    assert.equal(res.contribution_before_acquisition_minor, 6000000);
    assert.equal(res.total_marketing_cost_minor, 12000000);
    assert.equal(res.contribution_after_acquisition_minor, -6000000);
    assert.equal(res.attributed_roas.ratio, 3);
    assert.equal(res.observed_marketing_return.ratio, -0.5);
  });

  it("ET02: returns not_computable for zero denominators and marks immature cohorts provisional", () => {
    const res = calculateExperimentEconomics({
      currency: "CRC",
      scale: 2,
      cohortMature: false,
      leads: [makeLead("l1", "received"), makeLead("l2", "received", "test_lead")],
      sales: [],
      costs: [
        {
          ...BASE,
          id: "c1",
          experiment_id: "exp_1",
          category: "ad_spend",
          amount: { amount_minor: 5000000, currency: "CRC", scale: 2 },
          incurred_at: "2026-12-02T00:00:00Z",
          provider_expense_key: "meta_w1",
          allocation_method: "direct",
          reconciliation_status: "reconciled",
        },
      ],
    });

    assert.equal(res.cohort_status, "provisional");
    assert.equal(res.valid_unique_leads, 1); // test_lead excluded!
    assert.equal(res.cpql.status, "not_computable");
    assert.equal(res.cac.status, "not_computable");
    assert.equal(res.close_rate.status, "not_computable");
  });

  it("ET03: deduplicates CostEntry sharing the same provider_expense_key", () => {
    const res = calculateExperimentEconomics({
      currency: "CRC",
      scale: 2,
      cohortMature: true,
      leads: [makeLead("l1", "qualified")],
      sales: [],
      costs: [
        {
          ...BASE,
          id: "c_report",
          experiment_id: "exp_1",
          category: "ad_spend",
          amount: { amount_minor: 1000000, currency: "CRC", scale: 2 },
          incurred_at: "2026-12-02T00:00:00Z",
          provider_expense_key: "meta_inv_001",
          allocation_method: "direct",
          reconciliation_status: "pending",
        },
        {
          ...BASE,
          id: "c_invoice",
          experiment_id: "exp_1",
          category: "ad_spend",
          amount: { amount_minor: 1000000, currency: "CRC", scale: 2 },
          incurred_at: "2026-12-03T00:00:00Z",
          provider_expense_key: "meta_inv_001",
          allocation_method: "direct",
          reconciliation_status: "reconciled",
        },
      ],
    });

    assert.equal(res.ad_spend_minor, 1000000);
    assert.equal(res.deduplicated_cost_entries_count, 1);
  });

  it("ET04: rejects mixing currencies without registered exchange rate", () => {
    const res = calculateExperimentEconomics({
      currency: "CRC",
      scale: 2,
      cohortMature: true,
      leads: [],
      sales: [],
      costs: [
        {
          ...BASE,
          id: "c_usd",
          experiment_id: "exp_1",
          category: "ad_spend",
          amount: { amount_minor: 5000, currency: "USD", scale: 2 },
          incurred_at: "2026-12-02T00:00:00Z",
          provider_expense_key: "usd_1",
          allocation_method: "direct",
          reconciliation_status: "reconciled",
        },
      ],
    });
    assert.equal(res.status, "incompatible_currency_or_scale");
  });

  it("ET05 & ET06: excludes synthetic sales, counts 1 real sale across multi-platform attribution, and subtracts refunds", () => {
    const res = calculateExperimentEconomics({
      currency: "CRC",
      scale: 2,
      cohortMature: true,
      leads: [makeLead("l1", "won")],
      sales: [
        {
          ...BASE,
          id: "sale_real",
          lead_ids: ["l1"],
          external_sale_key: "inv_99",
          new_customer_status: "new",
          confirmed_at: "2026-12-05T00:00:00Z",
          confirmation_basis: "payment_gateway_receipt",
          net_revenue: { amount_minor: 20000000, currency: "CRC", scale: 2 },
          variable_cost: { amount_minor: 8000000, currency: "CRC", scale: 2 },
          refunds: { amount_minor: 5000000, currency: "CRC", scale: 2 },
          attribution_records: [
            { platform: "meta", credit: 0.5 },
            { platform: "google", credit: 0.5 },
          ],
        },
        {
          ...BASE,
          id: "sale_synth",
          lead_ids: ["l1"],
          external_sale_key: "test_synth_1",
          new_customer_status: "new",
          confirmed_at: "2026-12-05T00:00:00Z",
          confirmation_basis: "synthetic_test_sale",
          net_revenue: { amount_minor: 99999900, currency: "CRC", scale: 2 },
          variable_cost: { amount_minor: 0, currency: "CRC", scale: 2 },
          refunds: { amount_minor: 0, currency: "CRC", scale: 2 },
          attribution_records: [],
        },
      ],
      costs: [
        {
          ...BASE,
          id: "c1",
          experiment_id: "exp_1",
          category: "ad_spend",
          amount: { amount_minor: 5000000, currency: "CRC", scale: 2 },
          incurred_at: "2026-12-02T00:00:00Z",
          provider_expense_key: "meta_1",
          allocation_method: "direct",
          reconciliation_status: "reconciled",
        },
      ],
    });

    assert.equal(res.confirmed_sales_count, 1);
    assert.equal(res.net_revenue_after_refunds_minor, 15000000);
    assert.equal(res.contribution_before_acquisition_minor, 7000000);
    assert.equal(res.contribution_after_acquisition_minor, 2000000);
  });
});
