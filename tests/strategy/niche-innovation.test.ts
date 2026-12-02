import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MarketingStore } from "../../src/workflows/store.js";
import { onboardBusiness } from "../../src/business/onboarding.js";
import {
  buildValueInnovationBlueprint,
  scoreNicheOpportunities,
} from "../../src/strategy/niche-innovation.js";

describe("Niche Opportunity Discovery, ODI Scoring, Blue Ocean ERRC & Risk-Bounded Experiment (Lote 09)", () => {
  it("computes Ulwick ODI Opportunity Score accurately and flags unvalidated internal hypotheses (MC-103 / G03)", () => {
    const scored = scoreNicheOpportunities([
      {
        outcome_id: "out_price_clarity",
        job_step: "evaluar_opciones",
        desired_outcome: "Conocer costo real antes de trasladarse a consulta",
        importance: 9,
        current_satisfaction: 2,
        evidence_source: "reviews_and_reddit",
      },
      {
        outcome_id: "out_coffee_bar",
        job_step: "espera",
        desired_outcome: "Tener barra de cafe gourmet en sala de espera",
        importance: 3,
        current_satisfaction: 8,
        evidence_source: "internal_hypothesis",
      },
    ]);

    assert.equal(scored[0]?.outcome_id, "out_price_clarity");
    assert.equal(scored[0]?.opportunity_score, 16); // 9 + (9 - 2)
    assert.equal(scored[0]?.classification, "underserved_breakout");
    assert.equal(scored[0]?.needs_customer_validation, false);

    assert.equal(scored[1]?.outcome_id, "out_coffee_bar");
    assert.equal(scored[1]?.opportunity_score, 3); // 3 + max(3 - 8, 0)
    assert.equal(scored[1]?.classification, "overserved_cut_cost");
    assert.equal(scored[1]?.needs_customer_validation, true);
  });

  it("builds balanced ERRC blueprint and persists risk-bounded O15 experiment draft when economics exist", () => {
    const store = new MarketingStore(":memory:");

    onboardBusiness(store, {
      workspaceId: "ws_1",
      businessId: "biz_innov",
      actor: "user:santino",
      name: "Odonto Transparente",
      sector: "salud_dental",
      country: "CR",
      timezone: "America/Costa_Rica",
      reportingCurrency: "CRC",
      commercialOwner: "owner:ana",
      weeklyLeadsCapacity: 30,
      responseSlaMinutes: 5,
      paymentMethods: ["SINPE_MOVIL", "TASA_CERO"],
      objectives: ["diferenciacion_valor"],
      typicalSalesCycleDays: 7,
      brandTone: "claro",
      palette: ["#FFFFFF", "#0F4C81", "#F97316"],
      offer: {
        audience: "pacientes_cansados_de_sorpresas",
        problem: "precios_ocultos_y_esperas",
        deliverable: "diagnostico_con_presupuesto_cerrado",
        priceAmountMinor: 5000000, // 50,000 CRC
        variableCostAmountMinor: 2000000, // 20,000 CRC -> margin 30,000 CRC
      },
    });

    const blueprint = buildValueInnovationBlueprint(store, {
      workspaceId: "ws_1",
      businessId: "biz_innov",
      actor: "agent:strategist",
      targetSubNiche: "Profesionales GAM que odian cotizaciones opacas",
      outcomes: [
        {
          outcome_id: "out_1",
          job_step: "cotizar",
          desired_outcome: "Recibir desglose cerrado por escrito en la primera visita",
          importance: 9,
          current_satisfaction: 3,
          evidence_source: "reviews_and_reddit",
        },
        {
          outcome_id: "out_2",
          job_step: "sala_espera",
          desired_outcome: "Decoracion lujosa innecesaria",
          importance: 3,
          current_satisfaction: 7,
          evidence_source: "customer_interviews",
        },
      ],
      errc: {
        eliminate: ["Precios ocultos hasta terminar la revision", "Comisiones sorpresa en factura"],
        reduce: ["Burocracia previa de formularios largos", "Sobrecosto estetico de sala VIP"],
        raise: ["Claridad del desglose financiero antes de iniciar", "Velocidad de respuesta <= 5 min"],
        create: ["Garantia escrita de precio cerrado por 30 dias post-diagnostico"],
      },
      proposedWinningValueHook: "Precio cerrado por escrito desde tu diagnostico o la cita es gratis",
      saveExperimentDraft: true,
    });

    assert.equal(blueprint.status, "ready");
    assert.equal(blueprint.errc_matrix.is_balanced, true);
    assert.equal(blueprint.winning_value_thesis.top_underserved_outcomes.length, 1);
    assert.equal(blueprint.winning_value_thesis.overserved_cost_cut_candidates.length, 1);
    // Bounded budget: 3x margin (3 * 3,000,000 = 9,000,000 minor)
    assert.equal(blueprint.risk_bounded_experiment_spec.recommended_max_budget_minor, 9000000);
    assert.ok(blueprint.risk_bounded_experiment_spec.persisted_experiment);
    assert.equal(blueprint.risk_bounded_experiment_spec.persisted_experiment?.status, "draft");
    assert.equal(store.listEntities("ws_1", "biz_innov", "O15_Experiment").length, 1);
    assert.equal(store.listEntities("ws_1", "biz_other", "O15_Experiment").length, 0);

    store.close();
  });

  it("blocks paid innovation test when offer economics are missing and warns on unvalidated internal hypotheses", () => {
    const store = new MarketingStore(":memory:");

    onboardBusiness(store, {
      workspaceId: "ws_1",
      businessId: "biz_no_econ",
      actor: "user:santino",
      name: "Startup Sin Costos",
      sector: "saas",
      country: "CR",
      timezone: "America/Costa_Rica",
      reportingCurrency: "USD",
      commercialOwner: "owner:luis",
      weeklyLeadsCapacity: 20,
      responseSlaMinutes: 10,
      paymentMethods: ["tarjeta"],
      objectives: ["validar"],
      typicalSalesCycleDays: 14,
      brandTone: "directo",
      palette: ["#FFFFFF", "#0F172A"],
      offer: {
        audience: "pymes",
        problem: "control",
        deliverable: "software",
        priceAmountMinor: 4900,
        variableCostAmountMinor: null,
      },
    });

    const res = buildValueInnovationBlueprint(store, {
      workspaceId: "ws_1",
      businessId: "biz_no_econ",
      actor: "agent:strategist",
      targetSubNiche: "Talleres",
      outcomes: [
        {
          outcome_id: "o1",
          job_step: "onboarding",
          desired_outcome: "Configurar en 5 minutos",
          importance: 8,
          current_satisfaction: 3,
          evidence_source: "internal_hypothesis",
        },
      ],
      errc: {
        eliminate: [],
        reduce: [],
        raise: ["Velocidad de onboarding"],
        create: [],
      },
      proposedWinningValueHook: "Activo en 5 minutos",
      saveExperimentDraft: true,
    });

    assert.equal(res.status, "missing_critical_economics");
    assert.equal(res.risk_bounded_experiment_spec.can_launch_paid_test, false);
    assert.equal(res.risk_bounded_experiment_spec.persisted_experiment, null);
    assert.equal(res.errc_matrix.is_balanced, false);
    assert.ok(
      res.winning_value_thesis.evidence_honesty_warnings.some((w) =>
        w.includes("internal_hypothesis")
      )
    );

    store.close();
  });
});
