import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MarketingStore } from "../../src/workflows/store.js";
import { onboardBusiness } from "../../src/business/onboarding.js";
import {
  auditClientSalesFunnel,
  buildClientFunnelArchitecture,
} from "../../src/sales/client-funnel.js";

describe("Client Sales Funnel Design, Drop-off Leak Audit & Non-PII Kanban Board", () => {
  it("selects appropriate funnel archetype per client profile and lists missing prerequisites honestly", () => {
    const store = new MarketingStore(":memory:");

    onboardBusiness(store, {
      workspaceId: "ws_1",
      businessId: "biz_clinic",
      actor: "user:santino",
      name: "Clinica Estetica CR",
      sector: "salud_estetica",
      country: "CR",
      timezone: "America/Costa_Rica",
      reportingCurrency: "CRC",
      commercialOwner: "owner:ana",
      weeklyLeadsCapacity: 25,
      responseSlaMinutes: 5,
      paymentMethods: ["SINPE_MOVIL", "TASA_CERO"],
      objectives: ["citas_valoracion"],
      typicalSalesCycleDays: 10,
      websiteUrl: "https://esteticacr.example",
      brandTone: "profesional",
      palette: ["#FFFFFF", "#0F172A"],
      offer: {
        audience: "mujeres_gam",
        problem: "tratamiento_facial",
        deliverable: "valoracion_medica",
        priceAmountMinor: 3500000,
        variableCostAmountMinor: 1000000,
      },
    });

    const arch = buildClientFunnelArchitecture(store, {
      workspaceId: "ws_1",
      businessId: "biz_clinic",
    });

    assert.equal(arch.status, "ready");
    assert.equal(arch.selected_archetype, "landing_vsl_call");
    assert.equal(arch.stages.length, 5);
    assert.ok(
      arch.missing_funnel_prerequisites.some((p) => p.includes("Google Business Profile"))
    );

    store.close();
  });

  it("audits stage-by-stage drop-off leaks, source attribution, non-PII Kanban board, and repair actions", () => {
    const store = new MarketingStore(":memory:");

    onboardBusiness(store, {
      workspaceId: "ws_1",
      businessId: "biz_funnel_1",
      actor: "user:santino",
      name: "Taller Pro",
      sector: "automotriz",
      country: "CR",
      timezone: "America/Costa_Rica",
      reportingCurrency: "CRC",
      commercialOwner: "owner:carlos",
      weeklyLeadsCapacity: 30,
      responseSlaMinutes: 5,
      paymentMethods: [], // Missing payments on purpose
      objectives: ["citas_servicio"],
      typicalSalesCycleDays: 3,
      brandTone: "directo",
      palette: ["#FFFFFF", "#1E293B"],
      offer: {
        audience: "duenos_vehiculo",
        problem: "mantenimiento",
        deliverable: "diagnostico_y_servicio",
        priceAmountMinor: 8000000,
        variableCostAmountMinor: 3500000,
      },
    });

    const addLead = (
      id: string,
      status: "received" | "contacted" | "qualified" | "quoted" | "won" | "lost",
      source: string,
      selfAttr: string | null,
      receivedAt: string
    ) => {
      store.saveEntity("ws_1", "biz_funnel_1", "O24_Lead", {
        id,
        workspace_id: "ws_1",
        schema_version: "1.0",
        created_at: receivedAt,
        updated_at: receivedAt,
        created_by: "webhook",
        business_id: "biz_funnel_1",
        provider_lead_id: `ext_${id}`,
        contact_reference: `private://sensitive_phone_${id}`,
        received_at: receivedAt,
        source_ids: [source],
        campaign_ids: [],
        consent_basis: "inbound_whatsapp",
        dedup_status: "unique",
        qualification_status: status,
        owner: "carlos",
        self_reported_attribution: selfAttr,
      });
    };

    // 4 leads: 1 won (GBP), 2 stuck in quoted (Meta CTWA), 1 lost at contacted (Google Search)
    addLead("l1", "won", "google_business_profile", "Google Maps", "2026-11-29T10:00:00Z");
    addLead("l2", "quoted", "meta_ctwa", "Instagram Reel", "2026-11-28T10:00:00Z");
    addLead("l3", "quoted", "meta_ctwa", "ChatGPT", "2026-11-28T12:00:00Z");
    addLead("l4", "contacted", "google_search", null, "2026-12-01T09:00:00Z");

    const audit = auditClientSalesFunnel(store, {
      workspaceId: "ws_1",
      businessId: "biz_funnel_1",
      nowIso: "2026-12-02T10:00:00Z",
      staleQuoteHours: 24,
      priceVisibleBeforeInbox: false,
    });

    assert.equal(audit.status, "ok");
    assert.equal(audit.archetype, "whatsapp_direct_ctwa");
    assert.ok(audit.top_funnel_leak.includes("4_cotizacion_a_cierre"));
    assert.equal(audit.dropoff_steps.length, 4);
    assert.equal(audit.acquisition_sources_breakdown[0]?.source_id, "google_business_profile");
    assert.equal(audit.acquisition_sources_breakdown[0]?.win_rate_pct, 100);
    assert.equal(audit.self_reported_attribution_counts["ChatGPT"], 1);

    // Ensure Kanban board hides raw PII contact_reference
    const boardJson = JSON.stringify(audit.funnel_board);
    assert.equal(boardJson.includes("sensitive_phone"), false);
    const quotedCol = audit.funnel_board.find((c) => c.column === "quoted_or_pending");
    assert.equal(quotedCol?.count, 2);

    const repairCodes = new Set(audit.repair_actions.map((a) => a.code));
    assert.ok(repairCodes.has("PRICE_BY_INBOX_FRICTION"));
    assert.ok(repairCodes.has("MISSING_LOCAL_PAYMENT_METHODS"));
    assert.ok(repairCodes.has("RECOVER_STALE_FUNNEL_LEADS"));

    // Cross-business isolation check
    const otherAudit = auditClientSalesFunnel(store, {
      workspaceId: "ws_1",
      businessId: "biz_nonexistent",
    });
    assert.equal(otherAudit.status, "business_not_onboarded");

    store.close();
  });
});
