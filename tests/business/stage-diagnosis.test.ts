import assert from "node:assert/strict";
import test from "node:test";
import { onboardBusiness } from "../../src/business/onboarding.js";
import { diagnoseBusinessStageAndRouting } from "../../src/business/stage-diagnosis.js";
import { AgentCrm } from "../../src/crm/agent-crm.js";
import { MarketingStore } from "../../src/workflows/store.js";

test("Business stage diagnosis: routes self-reported stages accurately across Stage 0..5 and populates ready-to-use subagent prompts", () => {
  const s0 = diagnoseBusinessStageAndRouting(null, {
    workspaceId: "ws_1",
    businessName: "Café Altura CR",
    niche: "Cafetería de especialidad",
    countryCode: "CR",
  });
  assert.equal(s0.current_stage.stage_id, "stage_0_idea_and_validation");
  assert.equal(s0.current_stage.confidence, "initial_default");
  assert.ok(s0.recommended_next_actions.some((a) => a.mcp_tool === "market_country_tax_and_laws"));
  assert.equal(s0.ready_to_use_subagents[0]?.subagent_id, "subagent_validator_0_to_1");
  assert.ok(s0.ready_to_use_subagents[0]?.ready_prompt_template.includes("Café Altura CR"));

  const s1 = diagnoseBusinessStageAndRouting(null, {
    workspaceId: "ws_1",
    countryCode: "CR",
    hasLegalTaxSetup: true,
    hasBrandAndWeb: false,
  });
  assert.equal(s1.current_stage.stage_id, "stage_1_legal_brand_and_web");
  assert.equal(s1.ready_to_use_subagents[0]?.subagent_id, "subagent_brand_anti_slop");

  const s5 = diagnoseBusinessStageAndRouting(null, {
    workspaceId: "ws_1",
    teamCapacitySaturated: true,
  });
  assert.equal(s5.current_stage.stage_id, "stage_5_team_and_expansion");
  assert.equal(s5.ready_to_use_subagents[0]?.subagent_id, "subagent_growth_economist_and_talent");
});

test("Business stage diagnosis: reads live SQLite state to advance business automatically from Stage 1 -> 2 -> 3 -> 4 with strict G01 isolation", () => {
  const store = new MarketingStore(":memory:");
  try {
    onboardBusiness(store, {
      workspaceId: "ws_1",
      businessId: "biz_stage_1",
      actor: "test:owner",
      name: "Clínica Escazú",
      sector: "Odontología estética",
      country: "CR",
      timezone: "America/Costa_Rica",
      reportingCurrency: "USD",
      commercialOwner: "owner:cr",
      weeklyLeadsCapacity: 15,
      responseSlaMinutes: 5,
      paymentMethods: ["SINPE_MOVIL", "TASA_CERO"],
      objectives: ["citas_calificadas"],
      typicalSalesCycleDays: 7,
      websiteUrl: "https://clinica-escazu.example/",
      googleBusinessProfileUrl: "https://maps.google.com/?cid=101",
      brandTone: "clínico cálido",
      palette: ["#FFFFFF", "#0F4C81", "#F59E0B"],
      offer: {
        audience: "Adultos en Escazú y Santa Ana",
        problem: "Cotizaciones lentas y sin rango claro",
        deliverable: "Diagnóstico digital + plan cerrado",
        priceAmountMinor: 80000,
        variableCostAmountMinor: 30000,
      },
    });

    // Website + GBP + price + cost present, 0 leads -> Stage 2
    const stage2 = diagnoseBusinessStageAndRouting(store, {
      workspaceId: "ws_1",
      businessId: "biz_stage_1",
    });
    assert.equal(stage2.current_stage.stage_id, "stage_2_funnel_and_first_leads");
    assert.equal(stage2.current_stage.confidence, "verified_from_sqlite");

    // G01 isolation: unrelated business_id in same workspace sees onboarded: false -> Stage 0
    const isolated = diagnoseBusinessStageAndRouting(store, {
      workspaceId: "ws_1",
      businessId: "biz_stage_other",
    });
    assert.equal(isolated.observed_sqlite_signals?.onboarded, false);
    assert.equal(isolated.current_stage.stage_id, "stage_0_idea_and_validation");

    // Intake lead in unanswered 'received' state -> Stage 3
    const crm = new AgentCrm(store);
    const { lead } = crm.intakeLead({
      workspaceId: "ws_1",
      businessId: "biz_stage_1",
      actor: "test:agent",
      providerLeadId: "ctwa_1",
      contactReference: "private://c/1",
      sourceIds: ["meta_ctwa"],
      campaignIds: [],
      consentBasis: "inbound_whatsapp",
      idempotencyKey: "k_stage_1",
    });
    const stage3 = diagnoseBusinessStageAndRouting(store, {
      workspaceId: "ws_1",
      businessId: "biz_stage_1",
    });
    assert.equal(stage3.current_stage.stage_id, "stage_3_closing_and_first_sales");

    // Transition lead to won + record verified sale -> Stage 4
    crm.transitionLeadStatus({
      workspaceId: "ws_1",
      businessId: "biz_stage_1",
      leadId: lead.id,
      newStatus: "won",
      actor: "test:closer",
      evidenceReference: "invoice:001",
      idempotencyKey: "k_stage_2",
    });
    crm.recordVerifiedSale({
      workspaceId: "ws_1",
      businessId: "biz_stage_1",
      actor: "test:closer",
      leadIds: [lead.id],
      externalSaleKey: "sinpe_001",
      newCustomerStatus: "new",
      confirmationBasis: "payment_gateway_receipt",
      netRevenue: { amount_minor: 80000, currency: "USD", scale: 2 },
      variableCost: { amount_minor: 30000, currency: "USD", scale: 2 },
      refunds: { amount_minor: 0, currency: "USD", scale: 2 },
      attributionRecords: [],
    });

    const stage4 = diagnoseBusinessStageAndRouting(store, {
      workspaceId: "ws_1",
      businessId: "biz_stage_1",
    });
    assert.equal(stage4.current_stage.stage_id, "stage_4_economics_and_scale");
    assert.equal(stage4.observed_sqlite_signals?.verified_sales_count, 1);

    crm.intakeLead({
      workspaceId: "ws_1",
      businessId: "biz_stage_1",
      actor: "test:agent",
      providerLeadId: "ctwa_open",
      contactReference: "private://c/open",
      sourceIds: ["meta_ctwa"],
      campaignIds: [],
      consentBasis: "inbound_whatsapp",
      idempotencyKey: "k_stage_open",
    });
    const stillEconomics = diagnoseBusinessStageAndRouting(store, {
      workspaceId: "ws_1",
      businessId: "biz_stage_1",
    });
    assert.equal(stillEconomics.current_stage.stage_id, "stage_4_economics_and_scale");
    assert.ok((stillEconomics.observed_sqlite_signals?.unanswered_leads_count ?? 0) >= 1);
    assert.ok(
      stillEconomics.open_fronts.some((front) => front.front_id === "closing" && front.status === "open"),
    );
    assert.ok(
      stillEconomics.open_fronts.some((front) => front.front_id === "economics" && front.status === "open"),
    );
  } finally {
    store.close();
  }
});
