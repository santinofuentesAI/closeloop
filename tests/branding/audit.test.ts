import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { MarketingStore } from "../../src/workflows/store.js";
import {
  auditBrandIdentity,
  auditLogoSpec,
  calculateContrastRatio,
  NICHE_BRAND_BENCHMARKS,
  normalizeHexColor,
} from "../../src/branding/audit.js";

describe("Brand Identity, Logo Engineering, WCAG Contrast & Niche Benchmarks (Lote 07)", () => {
  it("computes W3C WCAG 2.1 contrast ratios accurately and flags inaccessible pastel-only palettes", async () => {
    assert.equal(normalizeHexColor("#0f4"), "#00FF44");
    assert.equal(normalizeHexColor("invalid"), null);
    assert.equal(calculateContrastRatio("#000000", "#FFFFFF"), 21);
    assert.ok(calculateContrastRatio("#0F172A", "#FFFFFF") >= 15);

    const pastelResult = await auditBrandIdentity(null, {
      workspaceId: "ws_1",
      businessId: null,
      actor: "agent:brand",
      brandName: "Estetica Pastel",
      niche: "beauty_luxury",
      paletteHexes: ["#FDE68A", "#FECDD3"],
    });

    assert.equal(pastelResult.palette_audit.has_accessible_text_pair, false);
    const codes = new Set(pastelResult.recommendations.map((r) => r.code));
    assert.ok(codes.has("WCAG_NO_ACCESSIBLE_PAIR"));
    assert.ok(codes.has("MISSING_LOGO_SPEC"));
  });

  it("validates SVG cleanliness, monochrome/micro-scale readiness, XSS rejection, and raster-in-SVG detection", () => {
    const cleanSvg = `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><circle cx="32" cy="32" r="24" fill="#0F4C81"/><path d="M20 32h24" stroke="#FFFFFF"/></svg>`;
    const cleanAudit = auditLogoSpec({ svgContent: cleanSvg, hasIconMarkAvatar: true });
    assert.equal(cleanAudit.mode, "svg_inspected");
    assert.equal(cleanAudit.svg_security_clean, true);
    assert.equal(cleanAudit.viewbox_present, true);
    assert.equal(cleanAudit.monochrome_ready, true);
    assert.equal(cleanAudit.micro_scale_friendly, true);
    assert.equal(cleanAudit.detected_colors_count, 2);

    const xssSvg = `<svg viewBox="0 0 32 32"><script>alert(1)</script><rect width="32" height="32" fill="#000"/></svg>`;
    const xssAudit = auditLogoSpec({ svgContent: xssSvg });
    assert.equal(xssAudit.svg_security_clean, false);

    const fakeRasterSvg = `<svg viewBox="0 0 100 100"><image href="data:image/png;base64,abc" width="100" height="100"/></svg>`;
    const rasterAudit = auditLogoSpec({ svgContent: fakeRasterSvg });
    assert.equal(rasterAudit.raster_embedded, true);
    assert.equal(rasterAudit.monochrome_ready, false);
  });

  it("covers all 8 recognizable niche benchmarks and inspects web brand signals with SSRF & G01 isolation", async () => {
    assert.equal(Object.keys(NICHE_BRAND_BENCHMARKS).length, 8);
    assert.ok(NICHE_BRAND_BENCHMARKS.tech_saas.recognized_market_exemplars.length >= 2);
    assert.ok(NICHE_BRAND_BENCHMARKS.food_gastronomy.color_strategy_60_30_10.differentiation_note.length > 10);

    const ssrfResult = await auditBrandIdentity(null, {
      workspaceId: "ws_1",
      businessId: null,
      actor: "agent:brand",
      brandName: "Test",
      niche: "tech_saas",
      paletteHexes: ["#0F172A", "#FFFFFF", "#F97316"],
      websiteUrl: "http://127.0.0.1:8080/",
    });
    assert.equal(ssrfResult.status, "invalid_input");

    const store = new MarketingStore(":memory:");
    const mockFetch = (async () =>
      new Response(
        `<html>
          <head>
            <link rel="icon" href="/favicon.svg" />
            <meta property="og:image" content="https://clinica.example/og.jpg" />
            <meta name="theme-color" content="#0F4C81" />
            <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;700" />
          </head>
          <body><svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="12" fill="#0F4C81"/></svg></body>
        </html>`,
        { status: 200, headers: { "content-type": "text/html" } }
      )) as typeof fetch;

    const cleanSvg = `<svg viewBox="0 0 64 64"><rect x="8" y="8" width="48" height="48" fill="#0F4C81"/><circle cx="32" cy="32" r="12" fill="#F97316"/></svg>`;
    const result = await auditBrandIdentity(store, {
      workspaceId: "ws_1",
      businessId: "biz_dental",
      actor: "agent:brand",
      brandName: "Sonrisa Clara",
      niche: "healthcare_clinics",
      paletteHexes: ["#FFFFFF", "#0F4C81", "#F97316"],
      fonts: ["Plus Jakarta Sans"],
      logo: { svgContent: cleanSvg, hasIconMarkAvatar: true },
      websiteUrl: "https://clinica.example/",
      fetchImpl: mockFetch,
    });

    assert.equal(result.status, "ok");
    assert.ok(result.score >= 95);
    assert.equal(result.web_brand_signals?.favicon_present, true);
    assert.equal(result.web_brand_signals?.og_image_present, true);
    assert.equal(result.web_brand_signals?.theme_color, "#0F4C81");
    assert.ok(result.web_brand_signals?.detected_fonts.includes("Plus Jakarta Sans"));
    assert.equal(store.listEntities("ws_1", "biz_dental", "O07_KnowledgeSource").length, 1);
    assert.equal(store.listEntities("ws_1", "biz_other", "O07_KnowledgeSource").length, 0);

    store.close();
  });
});
