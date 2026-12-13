import assert from "node:assert/strict";
import test from "node:test";
import { MarketingStore } from "../../src/workflows/store.js";
import { buildCompetitorPublicFootprint } from "../../src/market/competitor-footprint.js";
import { buildAdLayoutSpec } from "../../src/media/ad-layout-spec.js";

test("competitor footprint refuses tax files and invented sales", async () => {
  const store = new MarketingStore(":memory:");
  try {
    const report = await buildCompetitorPublicFootprint(store, {
      workspaceId: "ws_1",
      businessId: "biz_pan",
      actor: "dueno:test",
      countryCode: "CR",
      competitorName: "Pan del barrio",
    });
    assert.equal(report.status, "ok");
    assert.equal(report.what_we_could_see.site_reachable, null);
    assert.match(report.hacienda_note, /no entra a la cuenta/i);
    assert.ok(report.what_we_do_not_know.some((line) => /Hacienda/i.test(line)));
    assert.ok(report.official_desks_you_open_yourself.some((desk) => desk.url.includes("hacienda.go.cr")));
    assert.match(report.plain_summary, /No sabemos cuánto venden/i);
    assert.equal("tax_status" in report, false);
  } finally {
    store.close();
  }
});

test("ad layout keeps letters out of the photo and refuses to publish", () => {
  const spec = buildAdLayoutSpec({
    productName: "Pan dulce",
    whoBuys: "familias del barrio",
    priceMinor: 800_000,
    currencyName: "colones",
    proofYouCanShow: null,
  });
  assert.equal(spec.status, "draft");
  assert.equal(spec.ready_to_publish, false);
  assert.match(spec.scene_prompt, /Sin texto/i);
  assert.equal(spec.overlay.price_line?.includes("8"), true);
  assert.ok(spec.forbidden_in_the_image.some((rule) => /precio inventado/i.test(rule)));
  assert.equal(spec.sizes.length, 3);

  const missing = buildAdLayoutSpec({
    productName: "Pan dulce",
    whoBuys: "familias del barrio",
    priceMinor: null,
    currencyName: "colones",
    proofYouCanShow: null,
  });
  assert.equal(missing.overlay.price_line, null);
});
