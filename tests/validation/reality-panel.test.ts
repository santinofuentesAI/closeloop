import assert from "node:assert/strict";
import test from "node:test";
import { MarketingStore } from "../../src/workflows/store.js";
import { gateSpendTool } from "../../src/policies/tool-gate.js";
import { handleGuideRequest } from "../../src/guide/server.js";
import {
  recordRealConversation,
  runProductRealityPanel,
} from "../../src/validation/reality-panel.js";
import { DecisionReport, WorkflowRun } from "../../src/contracts/index.js";

const SEED = {
  workspaceId: "ws_guia",
  businessId: "biz_pan",
  actor: "dueno:test",
  businessName: "Panadería Sol",
  whatYouSell: "Pan dulce para fiestas",
  whoBuys: "Familias del barrio",
  problemYouSolve: "Se quedan sin pastel el día de la fiesta",
  countryCode: "CR",
  priceMinor: 800_000,
  costMinor: 300_000,
  fixedMonthlyMinor: 5_000_000,
};

test("product reality panel treats the persona essay as a hypothesis and refuses ads", () => {
  const store = new MarketingStore(":memory:");
  try {
    const report = runProductRealityPanel(store, { ...SEED, priceMinor: null, costMinor: null, fixedMonthlyMinor: null });
    assert.equal(report.status, "ok");
    assert.equal(report.decision, "inconclusive");
    assert.equal(report.decision_basis, "simulation_only");
    assert.equal(report.ready_to_spend_on_ads, false);
    assert.equal(report.personas.length, 5);
    assert.equal(report.numbers.sales_per_month_to_not_lose_money, null);
    assert.ok(report.numbers.missing_reasons.length >= 1);
    assert.equal(report.personas.every((persona) => persona.evidence_state === "hypothesis"), true);

    const priced = runProductRealityPanel(store, SEED);
    assert.equal(priced.numbers.money_left_per_sale_minor, 500_000);
    assert.equal(priced.numbers.sales_per_month_to_not_lose_money, 10);
    assert.equal(priced.decision, "inconclusive");

    const losing = runProductRealityPanel(store, { ...SEED, priceMinor: 100_000, costMinor: 400_000 });
    assert.equal(losing.decision, "stop");
    assert.equal(losing.decision_basis, "declared_unit_economics");
    assert.equal(losing.ready_to_spend_on_ads, false);

    const reports = store.listEntities<DecisionReport>("ws_guia", "biz_pan", "O31_DecisionReport");
    assert.ok(reports.length >= 1);
  } finally {
    store.close();
  }
});

test("a promise to buy does not count, and five past conversations can continue without ads", () => {
  const store = new MarketingStore(":memory:");
  try {
    runProductRealityPanel(store, SEED);
    const weak = recordRealConversation(store, {
      workspaceId: "ws_guia",
      businessId: "biz_pan",
      actor: "dueno:test",
      whoTheyAre: "Vecina",
      whatTheyAlreadyDo: "Me dijo que sí me compraría",
      quoteAboutThePast: "Suena rico, luego te encargo",
      whatTheyPaidLastTimeMinor: null,
      happenedInLast30Days: true,
    });
    assert.equal(weak.stored.counts, false);

    for (let i = 0; i < 5; i += 1) {
      recordRealConversation(store, {
        workspaceId: "ws_guia",
        businessId: "biz_pan",
        actor: "dueno:test",
        whoTheyAre: `Cliente ${i}`,
        whatTheyAlreadyDo: "La semana pasada compré el pastel en otro lado",
        quoteAboutThePast: "Pagué 7000 colones y llegué tarde a la fiesta",
        whatTheyPaidLastTimeMinor: 700_000,
        happenedInLast30Days: true,
      });
    }
    const report = runProductRealityPanel(store, SEED);
    assert.equal(report.real_conversations.counted, 5);
    assert.equal(report.real_conversations.ignored_because_they_are_not_about_the_past, 1);
    assert.equal(report.decision, "continue");
    assert.equal(report.decision_basis, "real_conversations");
    assert.equal(report.ready_to_spend_on_ads, false);
    assert.match(report.next_step_in_plain_spanish, /anuncio/i);
  } finally {
    store.close();
  }
});

test("guide speaks in plain language and spend tools stay closed without a policy", () => {
  const store = new MarketingStore(":memory:");
  try {
    const page = handleGuideRequest(store, "GET", "/", "");
    assert.equal(page.status, 200);
    assert.match(String(page.body), /no lo inventa/);

    const panel = handleGuideRequest(
      store,
      "POST",
      "/api/panel",
      JSON.stringify({
        businessName: "Panadería Sol",
        whatYouSell: "Pan dulce para fiestas",
        whoBuys: "Familias del barrio",
        problemYouSolve: "Se quedan sin pastel",
        countryCode: "CR",
        priceWhole: 8000,
        costWhole: 3000,
        fixedMonthlyWhole: 50000,
      })
    );
    assert.equal(panel.status, 200);
    const body = panel.body as { business_id: string; report: { numbers: { sales_per_month_to_not_lose_money: number } } };
    assert.equal(body.business_id, "biz_panaderia_sol");
    assert.equal(body.report.numbers.sales_per_month_to_not_lose_money, 10);

    const denied = gateSpendTool(store, "ws_guia", "campaign_publish", "biz_panaderia_sol");
    assert.equal(denied.allowed, false);
    const local = gateSpendTool(store, "ws_guia", "product_reality_panel", "biz_panaderia_sol");
    assert.equal(local.allowed, true);

    const runs = store.listEntities<WorkflowRun>("ws_guia", "biz_panaderia_sol", "O28_WorkflowRun");
    assert.equal(runs.length, 0);
  } finally {
    store.close();
  }
});
