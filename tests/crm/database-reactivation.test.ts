import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Lead, Offer, Sale } from "../../src/contracts/index.js";
import { mineDatabaseReactivationAndLtv } from "../../src/crm/database-reactivation.js";
import { MarketingStore } from "../../src/workflows/store.js";

describe("Database Reactivation & LTV Mining (G01 Isolated)", () => {
  it("mines dormant leads, cold quotes and real post-sale LTV cohorts without mixing businesses", () => {
    const store = new MarketingStore(":memory:");
    try {
      const nowSec = 1_770_000_000;
      const isoDaysAgo = (days: number) => new Date((nowSec - days * 86400) * 1000).toISOString();

      const offer: Offer = {
        id: "off_dental_1",
        workspace_id: "ws_1",
        business_id: "biz_dental",
        schema_version: "1.0",
        created_at: isoDaysAgo(60),
        updated_at: isoDaysAgo(60),
        created_by: "owner",
        audience: "Adultos",
        problem: "Dolor molar",
        deliverable: "Corona de zirconio",
        price_basis: { amount_minor: 35000, currency: "USD", scale: 2 },
        variable_cost_basis: null,
        eligibility: ["evaluación previa"],
        proof_ids: [],
        availability: "L-S",
        approval_status: "approved",
      };
      store.saveEntity("ws_1", "biz_dental", "O03_Offer", offer);

      const dormantLead: Lead = {
        id: "lead_dormant_1",
        workspace_id: "ws_1",
        business_id: "biz_dental",
        schema_version: "1.0",
        created_at: isoDaysAgo(10),
        updated_at: isoDaysAgo(10),
        created_by: "crm",
        provider_lead_id: null,
        contact_reference: "ct_dormant",
        received_at: isoDaysAgo(10),
        source_ids: ["meta_ads"],
        campaign_ids: [],
        consent_basis: "form",
        dedup_status: "unique",
        qualification_status: "contacted",
        owner: "sales",
      };
      const coldQuote: Lead = {
        ...dormantLead,
        id: "lead_quote_1",
        contact_reference: "ct_quote",
        received_at: isoDaysAgo(5),
        created_at: isoDaysAgo(5),
        updated_at: isoDaysAgo(5),
        qualification_status: "quoted",
      };
      const freshLead: Lead = {
        ...dormantLead,
        id: "lead_fresh_1",
        contact_reference: "ct_fresh",
        received_at: isoDaysAgo(0.5),
        created_at: isoDaysAgo(0.5),
        updated_at: isoDaysAgo(0.5),
      };
      const otherBizLead: Lead = {
        ...dormantLead,
        id: "lead_other_biz",
        business_id: "biz_other",
        contact_reference: "ct_other",
      };

      store.saveEntity("ws_1", "biz_dental", "O24_Lead", dormantLead);
      store.saveEntity("ws_1", "biz_dental", "O24_Lead", coldQuote);
      store.saveEntity("ws_1", "biz_dental", "O24_Lead", freshLead);
      store.saveEntity("ws_1", "biz_other", "O24_Lead", otherBizLead);

      const verifiedSale: Sale = {
        id: "sale_real_1",
        workspace_id: "ws_1",
        business_id: "biz_dental",
        schema_version: "1.0",
        created_at: isoDaysAgo(20),
        updated_at: isoDaysAgo(20),
        created_by: "stripe",
        lead_ids: ["lead_won_0"],
        external_sale_key: "cs_live_1",
        new_customer_status: "new",
        confirmed_at: isoDaysAgo(20),
        confirmation_basis: "payment_gateway_receipt",
        net_revenue: { amount_minor: 35000, currency: "USD", scale: 2 },
        variable_cost: null,
        refunds: { amount_minor: 0, currency: "USD", scale: 2 },
        attribution_records: [],
      };
      const syntheticSale: Sale = {
        ...verifiedSale,
        id: "sale_synth_1",
        external_sale_key: "cs_test_1",
        confirmation_basis: "synthetic_test_sale",
      };
      store.saveEntity("ws_1", "biz_dental", "O26_Sale", verifiedSale);
      store.saveEntity("ws_1", "biz_dental", "O26_Sale", syntheticSale);

      const res = mineDatabaseReactivationAndLtv(store, {
        workspaceId: "ws_1",
        businessId: "biz_dental",
        nowUnix: nowSec,
        dormantMinHours: 72,
        referralIncentiveText: "limpieza de cortesía",
      });

      assert.equal(res.status, "ready");
      assert.equal(res.summary.dormant_leads_found, 1);
      assert.equal(res.summary.cold_quotes_found, 1);
      assert.equal(res.summary.ltv_post_sale_opportunities, 1);
      assert.equal(res.summary.total_actionable, 3);
      assert.ok(res.sequences.every((s) => s.lead_id !== "lead_other_biz"));
      assert.ok(res.sequences.every((s) => s.sale_id !== "sale_synth_1"));
      const ltvSeq = res.sequences.find((s) => s.target_type === "ltv_followup_and_referral");
      assert.ok(ltvSeq?.message_template.includes("limpieza de cortesía"));
    } finally {
      store.close();
    }
  });
});
