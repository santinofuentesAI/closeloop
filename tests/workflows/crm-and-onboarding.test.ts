import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MarketingStore } from "../../src/workflows/store.js";
import { onboardBusiness } from "../../src/business/onboarding.js";
import { AgentCrm } from "../../src/crm/agent-crm.js";

describe("Business Onboarding & Agent-Friendly Native CRM (P1 / P5 foundation)", () => {
  it("onboards a business, detects missing economic fields without inventing them (G04), and isolates CRM leads", () => {
    const store = new MarketingStore(":memory:");

    const result = onboardBusiness(store, {
      workspaceId: "ws_1",
      businessId: "biz_cr_1",
      actor: "user:santino",
      name: "Clinica Dental GAM",
      sector: "salud_dental",
      country: "CR",
      timezone: "America/Costa_Rica",
      reportingCurrency: "CRC",
      commercialOwner: "owner:ana",
      weeklyLeadsCapacity: 35,
      responseSlaMinutes: 15,
      paymentMethods: ["SINPE_MOVIL", "TASA_CERO"],
      objectives: ["aumentar_evaluaciones_calificadas"],
      typicalSalesCycleDays: 7,
      brandTone: "cercano_profesional",
      palette: ["#0F172A", "#0EA5E9"],
      offer: {
        audience: "adultos_gam_25_55",
        problem: "dolor_o_estetica_dental",
        deliverable: "diagnostico_radiografico_y_plan",
        priceAmountMinor: 2500000,
        variableCostAmountMinor: null, // Unknown yet!
        missingCostReason: "pendiente_desglose_insumos_clinica",
      },
    });

    assert.ok(result.business.missing_fields.includes("offer.variable_cost_basis"));
    assert.equal(result.readyForPaidScale, false);

    const crm = new AgentCrm(store);

    // Idempotent lead intake (AT08)
    const first = crm.intakeLead({
      workspaceId: "ws_1",
      businessId: "biz_cr_1",
      actor: "webhook:whatsapp_ctwa",
      providerLeadId: "ctwa_clid_999",
      contactReference: "private://contacts/cr_999",
      sourceIds: ["meta_ctwa"],
      campaignIds: ["camp_1"],
      consentBasis: "inbound_whatsapp_message",
      selfReportedAttribution: "Instagram Reel",
      idempotencyKey: "intake_ctwa_999",
    });
    assert.equal(first.deduplicated, false);

    const duplicate = crm.intakeLead({
      workspaceId: "ws_1",
      businessId: "biz_cr_1",
      actor: "webhook:whatsapp_ctwa",
      providerLeadId: "ctwa_clid_999",
      contactReference: "private://contacts/cr_999",
      sourceIds: ["meta_ctwa"],
      campaignIds: ["camp_1"],
      consentBasis: "inbound_whatsapp_message",
      selfReportedAttribution: "Instagram Reel",
      idempotencyKey: "intake_ctwa_999",
    });
    assert.equal(duplicate.deduplicated, true);
    assert.equal(duplicate.lead.id, first.lead.id);

    // Qualify lead and confirm verified sale
    crm.transitionLeadStatus({
      workspaceId: "ws_1",
      businessId: "biz_cr_1",
      leadId: first.lead.id,
      newStatus: "qualified",
      actor: "agent:crm_triage",
      evidenceReference: "wa_triage_ok",
      idempotencyKey: "qual_1",
    });

    const sale = crm.recordVerifiedSale({
      workspaceId: "ws_1",
      businessId: "biz_cr_1",
      actor: "user:ana",
      leadIds: [first.lead.id],
      externalSaleKey: "fac_0012",
      newCustomerStatus: "new",
      confirmationBasis: "crm_human_confirmed_invoice",
      netRevenue: { amount_minor: 2500000, currency: "CRC", scale: 2 },
      variableCost: null,
      refunds: { amount_minor: 0, currency: "CRC", scale: 2 },
      attributionRecords: [{ method: "ctwa_clid", credit: 1 }],
    });
    assert.equal(sale.external_sale_key, "fac_0012");

    // Retrying with identical externalSaleKey must be idempotent (never double-count revenue)
    const duplicateSale = crm.recordVerifiedSale({
      workspaceId: "ws_1",
      businessId: "biz_cr_1",
      actor: "user:ana",
      leadIds: [first.lead.id],
      externalSaleKey: " fac_0012 ",
      newCustomerStatus: "new",
      confirmationBasis: "crm_human_confirmed_invoice",
      netRevenue: { amount_minor: 2500000, currency: "CRC", scale: 2 },
      variableCost: null,
      refunds: { amount_minor: 0, currency: "CRC", scale: 2 },
      attributionRecords: [{ method: "ctwa_clid", credit: 1 }],
    });
    assert.equal(duplicateSale.id, sale.id);

    // Case/whitespace-insensitive contact deduplication in intakeLead
    const dupCaseLead = crm.intakeLead({
      workspaceId: "ws_1",
      businessId: "biz_cr_1",
      actor: "agent:intake",
      providerLeadId: null,
      contactReference: " PRIVATE://contacts/CR_999 ",
      sourceIds: ["meta_ctwa"],
      campaignIds: ["cmp_1"],
      consentBasis: "user_initiated_whatsapp",
      idempotencyKey: "msg_retry_case",
    });
    assert.equal(dupCaseLead.deduplicated, true);
    assert.equal(dupCaseLead.lead.id, first.lead.id);

    // Agent summary omits raw contact_reference details and reports missing_fields honestly
    const summary = crm.getAgentSummary("ws_1", "biz_cr_1");
    assert.equal(summary.total_leads, 1);
    assert.equal(summary.by_status.qualified, 1);
    assert.equal(summary.verified_sales_count, 1);
    assert.ok(summary.missing_business_fields.includes("offer.variable_cost_basis"));

    // Another business sees 0 leads
    const otherSummary = crm.getAgentSummary("ws_1", "biz_other");
    assert.equal(otherSummary.total_leads, 0);

    store.close();
  });
});
