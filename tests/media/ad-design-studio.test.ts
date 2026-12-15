import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  autoFitFontSize,
  evaluateSpatialChecks,
  ProAdStyleArchetype,
  renderProAdDesignStudio,
} from "../../src/media/ad-design-studio.js";
import { ensureZokralFontconfig, resolveZokralFontsDir } from "../../src/branding/fontconfig.js";

describe("Pro Ad Design Studio (CreatiPoster + OpenDesign + Takumi/SVG Multi-Layer Anti-AI-Slop)", () => {
  it("renders all 14 distinct professional archetypes (6 PYME + 4 Tier-1 Global + 4 Editorial/Viral) with WCAG AA, bundled OFL fonts, and spatial validation", () => {
    const fontsDir = resolveZokralFontsDir();
    assert.ok(fs.existsSync(path.join(fontsDir, "Cinzel-Bold.ttf")));
    assert.ok(fs.existsSync(path.join(fontsDir, "InstrumentSerif-Italic.ttf")));
    const env = ensureZokralFontconfig();
    assert.ok(env.FONTCONFIG_FILE && fs.existsSync(env.FONTCONFIG_FILE));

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
      "vintage_midcentury",
      "editorial_collage",
      "viral_hook_bold",
      "mixed_media_doodle",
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
      assert.equal(res.spatial_checks.safe_margin_ok, true, `Safe margin failed for ${archetype}`);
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

    const tmpPng = path.join(os.tmpdir(), `zokral-studio-test-${Date.now()}.png`);
    const rendered = renderProAdDesignStudio({
      archetype: "viral_hook_bold",
      headline: "PRUEBA REAL",
      badgeText: "NUEVO",
      grainStrength: 2.8,
      outputPngPath: tmpPng,
    });
    if (rendered.rsvg_convert_available) {
      assert.ok(rendered.written_png_path && fs.existsSync(rendered.written_png_path));
      fs.rmSync(tmpPng, { force: true });
    }
  });

  it("detects real bounding-box collisions and margin overflows instead of hardcoding empty checks", () => {
    const checks = evaluateSpatialChecks(
      [
        { layer_id: "headline", role: "typography", x: 10, y: 100, width: 500, height: 200, z_index: 2 },
        { layer_id: "cta_pill", role: "cta", x: 200, y: 200, width: 400, height: 80, z_index: 3 },
      ],
      1080,
      1350,
      "4:5"
    );
    assert.equal(checks.safe_margin_ok, false);
    assert.ok(checks.collisions_detected.includes("margin_overflow:headline"));
    assert.ok(checks.collisions_detected.includes("collision:headline<>cta_pill"));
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
