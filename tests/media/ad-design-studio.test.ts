import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  autoFitFontSize,
  ProAdStyleArchetype,
  renderProAdDesignStudio,
} from "../../src/media/ad-design-studio.js";

describe("Pro Ad Design Studio (CreatiPoster + OpenDesign + Takumi/SVG Multi-Layer Anti-AI-Slop)", () => {
  it("renders all 10 distinct professional archetypes (6 PYME + 4 Tier-1 Global Agency) with WCAG AA contrast, editable layer protocol, and zero-text photo prompts", () => {
    const archetypes: ProAdStyleArchetype[] = [
      "dark_gourmet",
      "organic_split_arrow",
      "ranking_best_sellers",
      "organic_promo_frame",
      "retail_high_contrast",
      "editorial_prestige",
      "iconic_minimal_metaphor",
      "cgi_splash_hero",
      "split_portrait_brand_block",
      "depth_watermark_hero",
    ];

    for (const archetype of archetypes) {
      const res = renderProAdDesignStudio({
        archetype,
        brandName: "ZOKRAL",
        eyebrow: "PROMO DEL DÍA",
        headline: "DOCENA DE EMPANADAS",
        subheadline: "HORNEADAS AL MOMENTO",
        priceText: "$15.000",
        badgeText: "20% OFF",
        ctaText: "PEDÍ POR WHATSAPP",
        contactLine: "(506) 8845-1234",
        rankingItems: [
          { rank: 1, title: "Clásica", description: "Carne cortada a cuchillo", priceText: "12K" },
          { rank: 2, title: "Caprese", description: "Albahaca fresca y mozzarella", priceText: "14K" },
          { rank: 3, title: "Pollo", description: "Pollo especiado al horno", priceText: "13K" },
        ],
      });
      assert.equal(res.status, "ready", `Archetype ${archetype} should be ready (${res.reason})`);
      assert.equal(res.contrast_check.wcag_aa_passed, true, `WCAG AA failed for ${archetype}`);
      assert.ok(res.layer_protocol.length >= 1);
      assert.ok(res.clean_photo_prompt_7_components.includes("ZERO text"));
      assert.ok(res.svg_markup.startsWith("<svg "));
      assert.ok(res.svg_markup.includes("</svg>"));
    }

    // Verify 3-plane optical bokeh filter in depth_watermark_hero
    const depthRes = renderProAdDesignStudio({
      archetype: "depth_watermark_hero",
      brandName: "Zokral",
      headline: "ENJOY LIFE WITH US",
    });
    assert.ok(depthRes.svg_markup.includes('id="opticalBokeh"'));

    // Verify editorial_prestige places headline BEHIND subject layer (Depth Overlap)
    const edRes = renderProAdDesignStudio({
      archetype: "editorial_prestige",
      headline: "BARCELONA",
      heroImageUri: "https://example.com/cutout.png",
    });
    const headLayer = edRes.layer_protocol.find((l) => l.layer_id === "editorial_headline_behind");
    const subjLayer = edRes.layer_protocol.find((l) => l.layer_id === "editorial_subject_depth_overlap");
    assert.ok(headLayer && subjLayer && subjLayer.z_index > headLayer.z_index);
  });

  it("rejects low-contrast palettes honestly and scales long headlines without clipping", () => {
    const lowContrast = renderProAdDesignStudio({
      archetype: "dark_gourmet",
      headline: "OFERTA INVISIBLE",
      paletteOverride: { backgroundHex: "#111111", inkHex: "#1A1A1A" },
    });
    assert.equal(lowContrast.status, "invalid_contrast");
    assert.equal(lowContrast.contrast_check.wcag_aa_passed, false);

    const shortSize = autoFitFontSize("SÁBADO", 900, 128, 48);
    const longSize = autoFitFontSize("PROMOCIÓN ESPECIAL DE FIN DE SEMANA", 900, 128, 48);
    assert.ok(longSize < shortSize);
    assert.ok(longSize >= 48);
  });
});
