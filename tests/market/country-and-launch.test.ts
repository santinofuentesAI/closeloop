import assert from "node:assert/strict";
import test from "node:test";
import { buildZeroToOneLaunchPlan } from "../../src/business/zero-to-one.js";
import {
  fetchCountryMarketNews,
  lookupCountryTaxAndLaws,
} from "../../src/market/country-intelligence.js";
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

    // Antithesis check: when CAC exceeds unit contribution, profit goal units must be null (unviable, never fall back to pre-CAC margin)
    const unviableCac = buildZeroToOneLaunchPlan(store, {
      workspaceId: "ws_1",
      actor: "test:founder",
      businessName: "Negocio CAC Alto",
      niche: "Ecommerce",
      countryCode: "CR",
      currency: "USD",
      targetAudience: "B2C",
      painStatement: "Envío lento",
      promiseStatement: "Entrega hoy",
      pricePerUnitMinor: 5000,
      variableCostPerUnitMinor: 3000, // contrib = 2000
      monthlyFixedCostMinor: 10000,
      estimatedCacMinor: 2500, // post-CAC = -500 (unviable)
      monthlyProfitGoalMinor: 20000,
    });
    assert.equal(unviableCac.unit_economics.viability_flag, "unviable_negative_margin");
    assert.equal(unviableCac.unit_economics.break_even_scenarios.units_for_monthly_profit_goal, null);
  } finally {
    store.close();
  }
});

test("Country tax and law lookup: returns TRIBU-CR/SCIJ/CCSS for Costa Rica, fetches official portal safely with G12/SSRF guards, and enforces auth_required on blocked portals", async () => {
  const store = new MarketingStore(":memory:");
  try {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("news.google.com/rss/search")) {
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><item><title>Hacienda actualiza lineamientos de Tico Factura en TRIBU-CR</title><link>https://www.hacienda.go.cr/noticias/tico-factura</link><pubDate>Thu, 03 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>`,
          { status: 200, headers: { "Content-Type": "application/rss+xml" } },
        );
      }
      if (url.includes("ovitribucr.hacienda.go.cr")) {
        return new Response(
          `<html><head><title>TRIBU-CR Oficina Virtual Hacienda</title></head><body><h1>Tico Factura y Llave Criptografica</h1><h2>Declaraciones IVA y Renta</h2></body></html>`,
          { status: 200, headers: { "Content-Type": "text/html" } },
        );
      }
      return new Response("Forbidden", { status: 403 });
    };

    const crRes = await lookupCountryTaxAndLaws(store, {
      workspaceId: "ws_1",
      businessId: "biz_dental_cr",
      actor: "test:legal",
      country: "CR",
      businessNiche: "Clinica dental privada",
      fetchLive: true,
      fetchImpl: mockFetch,
    });

    assert.equal(crRes.status, "ok");
    assert.ok(
      crRes.tax_and_legal_portals.some((p) => p.domain === "ovitribucr.hacienda.go.cr"),
      "Costa Rica catalog must point to TRIBU-CR (ovitribucr.hacienda.go.cr)",
    );
    assert.ok(
      crRes.niche_specific_checks.some((c) => c.includes("Ministerio de Salud")),
    );
    assert.equal(crRes.portal_snapshot?.access_status, "ok");
    assert.ok(
      crRes.portal_snapshot?.title_sanitized?.startsWith("[UNTRUSTED_EXTERNAL_DATA]"),
    );
    assert.equal(crRes.official_news_items.length, 1);
    assert.ok(crRes.source !== null);

    // Portal returning 403 -> honest auth_required without bypass
    const blockedRes = await lookupCountryTaxAndLaws(store, {
      workspaceId: "ws_1",
      businessId: "biz_dental_cr",
      actor: "test:legal",
      country: "CR",
      businessNiche: "Clinica dental privada",
      fetchLive: true,
      targetPortalUrl: "https://privado.hacienda.go.cr/login",
      fetchImpl: async () => new Response("Auth required", { status: 403 }),
    });
    assert.equal(blockedRes.status, "auth_required");

    // SSRF guard blocks private loopback portal URLs
    const ssrfRes = await lookupCountryTaxAndLaws(store, {
      workspaceId: "ws_1",
      businessId: "biz_dental_cr",
      actor: "test:legal",
      country: "MX",
      businessNiche: "Tienda ecommerce",
      fetchLive: true,
      targetPortalUrl: "http://127.0.0.1:9000/admin",
    });
    assert.equal(ssrfRes.status, "invalid_input");
  } finally {
    store.close();
  }
});
