import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MOTION_PALETTE_PRESETS,
  MotionPalettePreset,
  buildAndRenderCollageMotion,
} from "../../src/media/motion-engine.js";

describe("Collage Editorial / Smooth Motion Video Engine (9:16 @ 60fps)", () => {
  it("validates WCAG AA across all 6 niche presets, generates portable 4-layer parallax script + QA sheet, and detects editorial warnings", () => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "zokral-motion-test-"));
    try {
      const presets = Object.keys(MOTION_PALETTE_PRESETS) as MotionPalettePreset[];
      for (const preset of presets) {
        const res = buildAndRenderCollageMotion(
          {
            title: `Demo ${preset}`,
            preset,
            outputDir: path.join(outDir, preset),
            runQaNow: preset === "crimson_alert",
            renderVideo: false,
          },
          [
            { startSec: 0, endSec: 1.8, darkMode: false, chico: "En 2017", clave: "SECRETO", claveCaps: true },
            { startSec: 1.8, endSec: 3.4, darkMode: true, chico: "Pagaron", clave: "$500M", claveCaps: true },
          ]
        );
        assert.equal(res.status, "ready");
        assert.equal(res.contrast_checks.wcag_aa_passed, true);
        assert.ok(res.files.manifest_path && fs.existsSync(res.files.manifest_path));
        assert.ok(res.files.script_path && fs.existsSync(res.files.script_path));
        if (preset === "crimson_alert" && res.tooling.python3_available && res.tooling.rsvg_convert_available) {
          assert.ok(res.files.qa_sheet_path && fs.existsSync(res.files.qa_sheet_path));
        }
      }
    } finally {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  });

  it("rejects low-contrast custom palettes and flags duplicate phrases or out-of-range screen durations", () => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "zokral-motion-bad-"));
    try {
      const bad = buildAndRenderCollageMotion(
        {
          title: "Bad Palette",
          paletteOverride: { papelHex: "#ffffff", colorHex: "#fefefe" },
          outputDir: outDir,
        },
        [{ startSec: 0, endSec: 1.5, clave: "TEST" }]
      );
      assert.equal(bad.status, "invalid_contrast");
      assert.equal(bad.contrast_checks.wcag_aa_passed, false);

      const warned = buildAndRenderCollageMotion(
        {
          title: "Warned",
          preset: "cobalt_finance",
          outputDir: outDir,
          runQaNow: false,
        },
        [
          { startSec: 0, endSec: 4.5, chico: "Hola", clave: "MUNDO" },
          { startSec: 4.5, endSec: 5.5, chico: "Hola", clave: "MUNDO" },
        ]
      );
      assert.equal(warned.status, "ready");
      assert.ok(warned.editorial_qa_warnings.some((w) => w.includes("rango recomendado")));
      assert.ok(warned.editorial_qa_warnings.some((w) => w.includes("frase duplicada")));
    } finally {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  });
});
