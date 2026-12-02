import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MarketingStore } from "../../src/workflows/store.js";
import { onboardBusiness } from "../../src/business/onboarding.js";
import { AgentCrm } from "../../src/crm/agent-crm.js";
import {
  buildGrowthStrategyBlueprint,
  diagnoseClosingPipeline,
} from "../../src/sales/closing-and-strategy.js";

const BASE_TS = "2026-12-01T10:00:00Z";

describe("Closing Pipeline Diagnosis & Full-Funnel Growth Strategy (Lote 08)", () => {
  it("computes Speed-to-Lead, detects stale quotes, excludes test leads, and respects G01 isolation", () => {
    const store = new MarketingStore(":memory:");
    onboardBusiness(store, {
      workspaceId: "ws_1",
      businessId: "biz_sales_1",
      actor: "user:santino",
      name: "Clinica Ortho",
      sector: "salud_dental",
      country: "CR",
      timezone: "America/Costa_Rica",
      reportingCurrency: "CRC",
      commercialOwner: "owner:ana",
      weeklyLeadsCapacity: 40,
      responseSlaMinutes: 10,
      paymentMethods: ["SINPE_MOVIL", "TASA_CERO"],
      objectives: ["citas_implantes"],
      typicalSalesCycleDays: 10,
      websiteUrl: "https://clinicaortho.cr",
      googleBusinessProfileUrl: "https://maps.google.com/?cid=555",
      brandTone: "claro",
      palette: ["#FFFFFF", "#0F4C81", "#F97316"],
      offer: {
        audience: "adultos_gam",
        problem: "dolor_dental",
        deliverable: "diagnostico_y_plan",
        priceAmountMinor: 10000000, // 100,000 CRC
        variableCostAmountMinor: 4000000, // 40,000 CRC
      },
    });

    // Lead 1: Fast response (3 min) -> qualified -> quoted -> won
    store.saveEntity("ws_1", "biz_sales_1", "O24_Lead", {
      id: "lead_1",
      workspace_id: "ws_1",
      schema_version: "1.0",
      created_at: BASE_TS,
      updated_at: BASE_TS,
      created_by: "webhook",
      business_id: "biz_sales_1",
      provider_lead_id: "ctwa_1",
      contact_reference: "private://1",
      received_at: "2026-12-01T10:00:00Z",
      source_ids: ["meta_ctwa"],
      campaign_ids: [],
      consent_basis: "inbound_whatsapp",
      dedup_status: "unique",
      qualification_status: "won",
      owner: "ana",
    });
    store.saveEntity("ws_1", "biz_sales_1", "O25_LeadEvent", {
      id: "ev_1a",
      workspace_id: "ws_1",
      schema_version: "1.0",
      created_at: "2026-12-01T10:03:00Z",
      updated_at: "2026-12-01T10:03:00Z",
      created_by: "ana",
      business_id: "biz_sales_1",
      lead_id: "lead_1",
      event_type: "status_transition",
      occurred_at: "2026-12-01T10:03:00Z",
      actor: "ana",
      evidence_reference: "wa_1",
      previous_state: "received",
      new_state: "contacted",
      idempotency_key: "k1a",
    });
    store.saveEntity("ws_1", "biz_sales_1", "O25_LeadEvent", {
      id: "ev_1b",
      workspace_id: "ws_1",
      schema_version: "1.0",
      created_at: "2026-12-01T10:20:00Z",
      updated_at: "2026-12-01T10:20:00Z",
      created_by: "ana",
      business_id: "biz_sales_1",
      lead_id: "lead_1",
      event_type: "status_transition",
      occurred_at: "2026-12-01T10:20:00Z",
      actor: "ana",
      evidence_reference: "wa_1_quote",
      previous_state: "contacted",
      new_state: "quoted",
      idempotency_key: "k1b",
    });

    // Lead 2: Slow response (45 min) -> stuck in quoted for > 72h
    store.saveEntity("ws_1", "biz_sales_1", "O24_Lead", {
      id: "lead_2",
      workspace_id: "ws_1",
      schema_version: "1.0",
      created_at: "2026-11-28T10:00:00Z",
      updated_at: "2026-11-28T10:00:00Z",
      created_by: "webhook",
      business_id: "biz_sales_1",
      provider_lead_id: "ctwa_2",
      contact_reference: "private://2",
      received_at: "2026-11-28T10:00:00Z",
      source_ids: ["google_business_profile"],
      campaign_ids: [],
      consent_basis: "inbound_whatsapp",
      dedup_status: "unique",
      qualification_status: "quoted",
      owner: "ana",
    });
    store.saveEntity("ws_1", "biz_sales_1", "O25_LeadEvent", {
      id: "ev_2a",
      workspace_id: "ws_1",
      schema_version: "1.0",
      created_at: "2026-11-28T10:45:00Z",
      updated_at: "2026-11-28T10:45:00Z",
      created_by: "ana",
      business_id: "biz_sales_1",
      lead_id: "lead_2",
      event_type: "status_transition",
      occurred_at: "2026-11-28T10:45:00Z",
      actor: "ana",
      evidence_reference: "wa_2",
      previous_state: "received",
      new_state: "quoted",
      idempotency_key: "k2a",
    });

    // Lead 3: Unanswered received > 30 mins
    store.saveEntity("ws_1", "biz_sales_1", "O24_Lead", {
      id: "lead_3",
      workspace_id: "ws_1",
      schema_version: "1.0",
      created_at: "2026-12-01T11:00:00Z",
      updated_at: "2026-12-01T11:00:00Z",
      created_by: "webhook",
      business_id: "biz_sales_1",
      provider_lead_id: null,
      contact_reference: "private://3",
      received_at: "2026-12-01T11:00:00Z",
      source_ids: ["google_search"],
      campaign_ids: [],
      consent_basis: "web_form",
      dedup_status: "unique",
      qualification_status: "received",
      owner: "ana",
    });

    // Synthetic test lead -> must be excluded!
    store.saveEntity("ws_1", "biz_sales_1", "O24_Lead", {
      id: "lead_test",
      workspace_id: "ws_1",
      schema_version: "1.0",
      created_at: BASE_TS,
      updated_at: BASE_TS,
      created_by: "qa",
      business_id: "biz_sales_1",
      provider_lead_id: null,
      contact_reference: "private://test",
      received_at: BASE_TS,
      source_ids: ["test"],
      campaign_ids: [],
      consent_basis: "test",
      dedup_status: "test_lead",
      qualification_status: "won",
      owner: "qa",
    });

    const diag = diagnoseClosingPipeline(store, {
      workspaceId: "ws_1",
      businessId: "biz_sales_1",
      nowIso: "2026-12-01T12:00:00Z",
      staleQuoteHours: 48,
    });

    assert.equal(diag.valid_unique_leads, 3);
    assert.equal(diag.stage_counts.won, 1);
    assert.equal(diag.speed_to_lead.measured_leads_count, 2);
    assert.equal(diag.speed_to_lead.pct_within_5_minutes, 50);
    assert.equal(diag.speed_to_lead.p90_first_response_minutes, 45);
    assert.equal(diag.funnel_rates.quote_to_close_rate.ratio, 0.5);
    assert.equal(diag.stale_leads.length, 2);
    assert.equal(diag.stale_leads[0]?.lead_id, "lead_3");
    assert.equal(diag.stale_leads[0]?.priority, "critical");
    assert.equal(diag.stale_leads[1]?.lead_id, "lead_2");
    assert.equal(diag.primary_bottleneck, "slow_speed_to_lead");

    // Empty business gets honest not_computable (ET02 / G04)
    const emptyDiag = diagnoseClosingPipeline(store, {
      workspaceId: "ws_1",
      businessId: "biz_other",
    });
    assert.equal(emptyDiag.valid_unique_leads, 0);
    assert.equal(emptyDiag.funnel_rates.contact_rate.status, "not_computable");
    assert.equal(emptyDiag.speed_to_lead.median_first_response_minutes, null);

    store.close();
  });

  it("builds full-funnel growth strategy calculating max break-even CAC when economics exist and refusing to invent conversion rates (G04)", () => {
    const store = new MarketingStore(":memory:");

    onboardBusiness(store, {
      workspaceId: "ws_1",
      businessId: "biz_ready",
      actor: "user:santino",
      name: "Urgencias Dentales",
      sector: "salud",
      country: "CR",
      timezone: "America/Costa_Rica",
      reportingCurrency: "CRC",
      commercialOwner: "owner:ana",
      weeklyLeadsCapacity: 30,
      responseSlaMinutes: 5,
      paymentMethods: ["SINPE_MOVIL", "TASA_CERO"],
      objectives: ["citas_urgentes"],
      typicalSalesCycleDays: 10,
      websiteUrl: "https://urgencias.cr",
      googleBusinessProfileUrl: "https://maps.google.com/?cid=777",
      brandTone: "directo",
      palette: ["#FFFFFF", "#0F172A", "#0EA5E9"],
      offer: {
        audience: "pacientes_gam",
        problem: "dolor_agudo",
        deliverable: "atencion_mismo_dia",
        priceAmountMinor: 10000000,
        variableCostAmountMinor: 3000000,
      },
    });

    const readyStrategy = buildGrowthStrategyBlueprint(store, {
      workspaceId: "ws_1",
      businessId: "biz_ready",
      demandProfile: "urgent_existing_demand",
      targetMonthlySales: 20,
      emailMonthlyVolumeEstimate: 6000,
    });

    assert.equal(readyStrategy.status, "ready");
    assert.equal(readyStrategy.ready_for_paid_scale, true);
    assert.equal(readyStrategy.unit_economics.contribution_margin_minor, 7000000);
    assert.equal(readyStrategy.unit_economics.max_break_even_cac_minor, 7000000);
    assert.equal(readyStrategy.unit_economics.recommended_target_cac_minor, 2450000);
    // Must not invent close rate with <5 CRM leads
    assert.equal(readyStrategy.unit_economics.estimated_weekly_leads_needed, null);
    assert.ok(readyStrategy.unit_economics.leads_needed_missing_reason.includes("minimum_5_leads"));
    assert.ok(readyStrategy.channel_roadmap[0]?.channel.includes("Google Business Profile"));
    assert.ok(
      readyStrategy.retention_and_deliverability_checklist.email_compliance_required.some((x) =>
        x.includes("DMARC")
      )
    );

    // Business with missing variable cost -> blocked from paid scale without guessing (G04)
    onboardBusiness(store, {
      workspaceId: "ws_1",
      businessId: "biz_incomplete",
      actor: "user:santino",
      name: "Consultora X",
      sector: "b2b",
      country: "CR",
      timezone: "America/Costa_Rica",
      reportingCurrency: "USD",
      commercialOwner: "owner:luis",
      weeklyLeadsCapacity: 15,
      responseSlaMinutes: 10,
      paymentMethods: ["transferencia"],
      objectives: ["reuniones"],
      typicalSalesCycleDays: 21,
      brandTone: "sobrio",
      palette: ["#FFFFFF", "#1E293B"],
      offer: {
        audience: "pymes",
        problem: "procesos",
        deliverable: "diagnostico",
        priceAmountMinor: 150000,
        variableCostAmountMinor: null,
        missingCostReason: "pendiente_horas_consultor",
      },
    });

    const blockedStrategy = buildGrowthStrategyBlueprint(store, {
      workspaceId: "ws_1",
      businessId: "biz_incomplete",
    });
    assert.equal(blockedStrategy.status, "missing_critical_economics");
    assert.equal(blockedStrategy.ready_for_paid_scale, false);
    assert.equal(blockedStrategy.unit_economics.computable, false);
    assert.equal(blockedStrategy.unit_economics.max_break_even_cac_minor, null);

    // Verify CRM helper works cleanly with real intake + sales
    const crm = new AgentCrm(store);
    assert.equal(crm.getAgentSummary("ws_1", "biz_ready").total_leads, 0);

    store.close();
  });
});
