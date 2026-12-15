import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { handleGuideRequest } from "../../src/guide/server.js";
import { MarketingStore } from "../../src/workflows/store.js";

describe("Zokral Multi-Tab Guide & Visual Studio", () => {
  it("renders multi-tab HTML UI and serves panel, landing, ad-preview, motion, reactivation, tiktok-live and attribution routes", () => {
    const store = new MarketingStore(":memory:");
    try {
      const htmlRes = handleGuideRequest(store, "GET", "/", "");
      assert.equal(htmlRes.status, 200);
      const html = String(htmlRes.body);
      assert.ok(html.includes('id="seed"'));
      assert.ok(html.includes('id="landing-form"'));
      assert.ok(html.includes('id="ad-form"'));
      assert.ok(html.includes('id="tiktok-form"'));
      assert.ok(html.includes('role="tablist"'));

      const panelRes = handleGuideRequest(
        store,
        "POST",
        "/api/panel",
        JSON.stringify({
          businessName: "Taller Café",
          whatYouSell: "Tueste especial por suscripción",
          whoBuys: "Oficinas en San José",
          problemYouSolve: "Café quemado e inconsistente",
          countryCode: "CR",
          priceWhole: 24,
          costWhole: 11,
          fixedMonthlyWhole: 650,
        })
      );
      assert.equal(panelRes.status, 200);
      const bizId = (panelRes.body as { business_id: string }).business_id;
      assert.equal(bizId, "biz_taller_cafe");

      const landingRes = handleGuideRequest(
        store,
        "POST",
        "/api/landing",
        JSON.stringify({
          businessId: bizId,
          brandName: "Taller Café",
          headline: "Café recién tostado cada lunes",
          tone: "editorial_studio",
          utmContent: "landing_cafe_01",
        })
      );
      assert.equal(landingRes.status, 200);
      const landing = (landingRes.body as { landing: { anti_slop_score: number } }).landing;
      assert.equal(landing.anti_slop_score, 100);

      const adRes = handleGuideRequest(
        store,
        "POST",
        "/api/ad-preview",
        JSON.stringify({
          businessId: bizId,
          archetype: "editorial_prestige",
          format: "4:5",
          headline: "TUESTE DE ORIGEN",
          subheadline: "Lote fresco verificado por cosecha.",
          priceText: "$24",
        })
      );
      assert.equal(adRes.status, 200);
      const adPayload = adRes.body as {
        ad: { svg_markup: string };
        attribution: { utm_content: string } | null;
      };
      assert.ok(adPayload.ad.svg_markup.includes("<svg"));
      assert.ok(adPayload.attribution?.utm_content);

      const motionRes = handleGuideRequest(
        store,
        "POST",
        "/api/motion-blueprint",
        JSON.stringify({
          businessId: bizId,
          hookText: "PRIMER SEGUNDO",
          bodyText: "EL CIERRE MIDE EL NEGOCIO",
        })
      );
      assert.equal(motionRes.status, 200);

      const ttRes = handleGuideRequest(
        store,
        "POST",
        "/api/tiktok-live",
        JSON.stringify({
          businessId: bizId,
          viewerHandle: "@ana_cafe",
          commentText: "Cuánto cuesta la suscripción?",
        })
      );
      assert.equal(ttRes.status, 200);
      assert.equal(
        (ttRes.body as { tiktok_event: { status: string } }).tiktok_event.status,
        "lead_captured"
      );

      const reactRes = handleGuideRequest(
        store,
        "POST",
        "/api/reactivation",
        JSON.stringify({ businessId: bizId })
      );
      assert.equal(reactRes.status, 200);

      const attrRes = handleGuideRequest(
        store,
        "POST",
        "/api/attribution",
        JSON.stringify({ businessId: bizId })
      );
      assert.equal(attrRes.status, 200);
      const attrCreatives = (attrRes.body as { attribution: { creatives: unknown[] } }).attribution
        .creatives;
      assert.ok(attrCreatives.length >= 1);
    } finally {
      store.close();
    }
  });
});
