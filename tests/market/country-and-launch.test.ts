import assert from "node:assert/strict";
import test from "node:test";
import { buildZeroToOneLaunchPlan } from "../../src/business/zero-to-one.js";
import { fetchCountryMarketNews } from "../../src/market/country-intelligence.js";
import { MarketingStore } from "../../src/workflows/store.js";

test("Country intelligence: returns curated CR/MX/US outlets, parses live RSS, enforces SSRF guard on custom RSS, and deduplicates KT05", async () => {
  const store = new MarketingStore(":memory:");
  try {
    const mockRss = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <title>Noticias Mercado CR</title>
          <item>
            <title>PYMES en Costa Rica aumentan pagos por SINPE Móvil en 2026</title>
            <link>https://www.elfinancierocr.com/economia/sinpe-pymes-2026</link>
            <pubDate>Thu, 03 Dec 2026 12:00:00 GMT</pubDate>
            <source url="https://www.elfinancierocr.com">El Financiero CR</source>
          </item>
        </channel>
      </rss>`;

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("news.google.com/rss/search")) {
        return new Response(mockRss, {
          status: 200,
          headers: { "Content-Type": "application/rss+xml" },
        });
      }
      return new Response("Not found", { status: 404 });
    };

    const res = await fetchCountryMarketNews(store, {
      workspaceId: "ws_1",
      businessId: "biz_cr_1",
      actor: "test:agent",
      country: "CR",
      topicQuery: "pymes comercio electronico",
      fetchImpl: mockFetch,
    });

    assert.equal(res.status, "ok");
    assert.equal(res.country_catalog.country_code, "CR");
    assert.ok(
      res.country_catalog.recommended_business_media.some((o) =>
        o.name.includes("El Financiero"),
      ),
    );
    assert.ok(res.country_catalog.local_payment_methods.includes("SINPE_MOVIL"));
    assert.equal(res.items.length, 1);
    assert.ok(res.items[0]?.title.startsWith("[UNTRUSTED_EXTERNAL_DATA]"));
    assert.ok(res.signal_themes.some((t) => t.theme === "pagos_y_fintech"));
    assert.ok(res.recommended_search_queries.length >= 2);
    assert.ok(res.source !== null);

    // SSRF guard rejects private loopback RSS URLs
    const ssrfRes = await fetchCountryMarketNews(store, {
      workspaceId: "ws_1",
      businessId: "biz_cr_1",
      actor: "test:agent",
      country: "CR",
      topicQuery: "pymes",
      customRssUrl: "http://127.0.0.1:8080/internal-rss",
      fetchImpl: mockFetch,
    });
    assert.equal(ssrfRes.status, "invalid_input");

    // Repeat identical fetch verifies KT05 hash deduplication (same source.id reused)
    const res2 = await fetchCountryMarketNews(store, {
      workspaceId: "ws_1",
      businessId: "biz_cr_1",
      actor: "test:agent",
      country: "CR",
      topicQuery: "pymes comercio electronico",
      fetchImpl: mockFetch,
    });
    assert.equal(res2.source?.id, res.source?.id);
  } finally {
    store.close();
  }
});

test("Zero-to-one business planner: calculates exact break-even units when costs exist, keeps null when missing (G04), and optionally persists Business/Offer", () => {
  const store = new MarketingStore(":memory:");
  try {
    const partial = buildZeroToOneLaunchPlan(store, {
      workspaceId: "ws_1",
      actor: "test:founder",
      businessName: "Taller Solar CR",
      niche: "Energía solar residencial",
      countryCode: "CR",
      currency: "CRC",
      targetAudience: "Propietarios de vivienda en GAM",
      painStatement: "Recibos eléctricos altos sin retorno claro",
      promiseStatement: "Instalación llave en mano con ahorro medible",
      pricePerUnitMinor: 1200000,
    });

    assert.equal(partial.status, "ok");
    assert.equal(partial.unit_economics.monthly_break_even_units, null);
    assert.equal(partial.unit_economics.viability_flag, "insufficient_financial_data");
    assert.ok(partial.unit_economics.missing_reasons.length >= 2);
    assert.equal(partial.week_1_to_4_sequence.length, 4);

    const complete = buildZeroToOneLaunchPlan(store, {
      workspaceId: "ws_1",
      businessId: "biz_solar_cr",
      actor: "test:founder",
      businessName: "Taller Solar CR",
      niche: "Energía solar residencial",
      countryCode: "CR",
      currency: "USD",
      primaryChannel: "whatsapp",
      targetAudience: "Propietarios de vivienda en GAM",
      painStatement: "Recibos eléctricos altos sin retorno claro",
      promiseStatement: "Instalación llave en mano con ahorro medible",
      pricePerUnitMinor: 300000, // $3,000.00
      variableCostPerUnitMinor: 180000, // $1,800.00 -> unit contrib $1,200.00
      monthlyFixedCostMinor: 360000, // $3,600.00 -> break-even 3 units
      estimatedCacMinor: 20000, // $200.00 -> post-CAC contrib $1,000.00
      persistBusinessAndOffer: true,
    });

    assert.equal(complete.unit_economics.unit_contribution_before_acquisition_minor, 120000);
    assert.equal(complete.unit_economics.contribution_after_acquisition_minor, 100000);
    assert.equal(complete.unit_economics.monthly_break_even_units, 3);
    assert.equal(complete.unit_economics.viability_flag, "viable_positive_contribution");
    assert.equal(complete.persisted_onboarding?.business.business_id, "biz_solar_cr");

    const savedBiz = store.getEntity("ws_1", "biz_solar_cr", "O01_Business", "biz_solar_cr");
    assert.ok(savedBiz !== null);
  } finally {
    store.close();
  }
});
