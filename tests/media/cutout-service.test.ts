import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { runProCutoutComposite } from "../../src/media/cutout-service.js";

describe("Pro Cutout & Alpha Matting Compositing Service", () => {
  it("reports missing_input honestly when source file does not exist", () => {
    const res = runProCutoutComposite({
      inputImagePath: "/tmp/non-existent-zokral-cutout.jpg",
      outputCutoutPngPath: "/tmp/out.png",
    });
    assert.equal(res.status, "missing_input");
    assert.equal(res.cutout_png_path, null);
  });

  it("extracts transparent PNG cutout + cast shadow cleanly when python3 Pillow/NumPy are available", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "zokral-cutout-"));
    try {
      const srcImg = path.join(tmpDir, "studio_subject.jpg");
      const outCut = path.join(tmpDir, "subject_cutout.png");
      const outSh = path.join(tmpDir, "subject_shadow.png");

      // Create synthetic 120x120 dark subject centered on clean white studio backdrop
      const mk = spawnSync(
        "python3",
        [
          "-c",
          "import sys, numpy as np; from PIL import Image; a=np.full((120,120,3),248,dtype=np.uint8); a[30:95,35:85]=[35,28,24]; Image.fromarray(a).save(sys.argv[1])",
          srcImg,
        ],
        { stdio: "ignore" }
      );
      if (mk.status === 0 && fs.existsSync(srcImg)) {
        const res = runProCutoutComposite({
          inputImagePath: srcImg,
          outputCutoutPngPath: outCut,
          outputShadowPngPath: outSh,
          backgroundMode: "white_studio",
          targetEnvHex: "#181614",
        });
        if (res.python3_available) {
          assert.equal(res.status, "ready");
          assert.ok(fs.existsSync(outCut));
          assert.ok(fs.existsSync(outSh));
          assert.ok(res.pipeline_steps_applied.includes("border_flood_fill"));
          assert.ok(res.dimensions && res.dimensions.width > 0 && res.dimensions.height > 0);
        }
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
