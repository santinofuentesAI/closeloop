import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { normalizeHexColor } from "../branding/audit.js";

export type CutoutBackgroundMode = "white_studio" | "quadratic_wall" | "dark_studio";

export interface ProCutoutInput {
  inputImagePath: string;
  outputCutoutPngPath: string;
  outputShadowPngPath?: string | null;
  backgroundMode?: CutoutBackgroundMode;
  targetEnvHex?: string | null;
  bottomFadeRatio?: number | null;
  erodePx?: number | null;
  threshold?: number | null;
  castShadowBlurPx?: number | null;
  castShadowOpacity?: number | null;
}

export interface ProCutoutResult {
  status: "ready" | "missing_input" | "missing_tooling" | "failed";
  reason: string;
  background_mode: CutoutBackgroundMode;
  target_env_hex: string;
  cutout_png_path: string | null;
  cast_shadow_png_path: string | null;
  dimensions: { width: number; height: number } | null;
  pipeline_steps_applied: string[];
  python3_available: boolean;
}

function checkPythonImagingAvailable(): boolean {
  try {
    const res = spawnSync("python3", ["-c", "import numpy, PIL; print('ok')"], {
      stdio: "ignore",
      timeout: 3000,
    });
    return res.status === 0;
  } catch {
    return false;
  }
}

function buildCutoutPythonScript(): string {
  return `
import sys, json
import numpy as np
from PIL import Image, ImageFilter
from collections import deque

try:
    from scipy import ndimage
    HAS_SCIPY = True
except Exception:
    HAS_SCIPY = False

cfg = json.loads(sys.argv[1])
src = cfg["inputImagePath"]
out_cut = cfg["outputCutoutPngPath"]
out_sh = cfg.get("outputShadowPngPath")
mode = cfg.get("backgroundMode", "quadratic_wall")
env_hex = cfg.get("targetEnvHex", "#181614").lstrip("#")
env_rgb = np.array([int(env_hex[i:i+2], 16) for i in (0, 2, 4)], dtype=np.float32)
bot_ratio = float(cfg.get("bottomFadeRatio", 0.16))
erode_px = int(cfg.get("erodePx", 2))
thresh = float(cfg.get("threshold", 25.0))
sh_blur = float(cfg.get("castShadowBlurPx", 24.0))
sh_op = float(cfg.get("castShadowOpacity", 0.60))

im = Image.open(src).convert("RGB")
im.thumbnail((1800, 1800), Image.Resampling.LANCZOS)
arr = np.array(im).astype(np.float32)
H, W = arr.shape[:2]

yy, xx = np.mgrid[0:H, 0:W]
xn = (xx / max(1, W)) * 2 - 1
yn = (yy / max(1, H)) * 2 - 1

if mode == "white_studio":
    bg_model = np.full_like(arr, 250.0)
    is_bg_cand = (arr[:, :, 0] > 232) & (arr[:, :, 1] > 232) & (arr[:, :, 2] > 232)
elif mode == "dark_studio":
    bg_model = np.full_like(arr, 6.0)
    is_bg_cand = arr.max(axis=2) < thresh
else:
    wall_mask = (
        (xx < int(W * 0.14)) | (xx > int(W * 0.86)) |
        ((yy < int(H * 0.04)) & ((xx < int(W * 0.30)) | (xx > int(W * 0.70))))
    )
    A = np.column_stack([
        np.ones(wall_mask.sum()),
        xn[wall_mask], yn[wall_mask],
        xn[wall_mask] ** 2, xn[wall_mask] * yn[wall_mask], yn[wall_mask] ** 2,
    ])
    A_full = np.column_stack([
        np.ones(H * W),
        xn.ravel(), yn.ravel(),
        (xn ** 2).ravel(), (xn * yn).ravel(), (yn ** 2).ravel(),
    ])
    bg_model = np.zeros_like(arr)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(A, arr[:, :, c][wall_mask], rcond=None)
        bg_model[:, :, c] = (A_full @ coef).reshape(H, W)
    diff = np.sqrt(np.sum((arr - bg_model) ** 2, axis=2))
    is_bg_cand = diff < thresh

# Flood-fill connected to outer borders so interior subject highlights survive
visited = np.zeros((H, W), dtype=bool)
q = deque()
for y in range(H):
    for x in (0, W - 1):
        if is_bg_cand[y, x] and not visited[y, x]:
            visited[y, x] = True; q.append((y, x))
for x in range(W):
    for y in (0, H - 1):
        if is_bg_cand[y, x] and not visited[y, x]:
            visited[y, x] = True; q.append((y, x))

while q:
    y, x = q.popleft()
    for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
        if 0 <= ny < H and 0 <= nx < W and not visited[ny, nx]:
            if is_bg_cand[ny, nx]:
                visited[ny, nx] = True; q.append((ny, nx))

fg_init = ~visited
steps = ["border_flood_fill"]

if HAS_SCIPY and fg_init.any():
    fg_init = ndimage.binary_fill_holes(fg_init)
    lbl, nc = ndimage.label(fg_init)
    if nc > 1:
        sz = ndimage.sum(fg_init, lbl, range(1, nc + 1))
        fg_init = (lbl == (np.argmax(sz) + 1))

    pad = 20
    fg_pad = np.pad(fg_init, pad, mode="constant", constant_values=False)
    e_rad = max(2, erode_px + 3)
    cy, cx = np.ogrid[-e_rad:e_rad + 1, -e_rad:e_rad + 1]
    fg_sure = ndimage.binary_erosion(fg_pad, structure=(cx ** 2 + cy ** 2) <= (e_rad ** 2))[pad:-pad, pad:-pad]
    cy_d, cx_d = np.ogrid[-8:9, -8:9]
    bg_sure = ~ndimage.binary_dilation(fg_pad, structure=(cx_d ** 2 + cy_d ** 2) <= 64)[pad:-pad, pad:-pad]

    if fg_sure.any():
        dist_fg, nearest_idx = ndimage.distance_transform_edt(~fg_sure, return_indices=True)
        F_est = arr[nearest_idx[0], nearest_idx[1], :]
        FB = F_est - bg_model
        IB = arr - bg_model
        alpha_proj = np.clip(np.sum(IB * FB, axis=2) / (np.sum(FB * FB, axis=2) + 1e-4), 0.0, 1.0)
        ramp = np.clip(1.0 - (dist_fg / 10.0), 0.0, 1.0)
        alpha_raw = np.where(fg_sure, 1.0, np.where(bg_sure, 0.0, np.clip(alpha_proj * ramp, 0.0, 1.0)))
        alpha_smooth = ndimage.gaussian_filter(alpha_raw, sigma=1.1)
        alpha_final = np.where(fg_sure, 1.0, np.where(bg_sure & (alpha_smooth < 0.03), 0.0, alpha_smooth))

        # Color decontamination (defringing) + subtle rim tint toward targetEnvHex
        defringe_w = np.clip((0.96 - alpha_final) / 0.50, 0.0, 1.0)[:, :, None]
        arr_clean = arr * (1.0 - defringe_w) + F_est * defringe_w
        dist_in = ndimage.distance_transform_edt(alpha_final > 0.25)
        rim_w = (np.exp(-dist_in / 16.0) * 0.24)[:, :, None]
        arr_clean = arr_clean * (1.0 - rim_w) + env_rgb * rim_w
        steps.extend(["trimap_vector_alpha_matting", "color_decontamination", "edge_light_wrap_tint"])
    else:
        alpha_final = fg_init.astype(np.float32)
        arr_clean = arr
else:
    alpha_final = fg_init.astype(np.float32)
    arr_clean = arr

if bot_ratio > 0.0:
    fade_h = max(1, int(H * min(0.45, bot_ratio)))
    bot_alpha = np.ones((H, 1), dtype=np.float32)
    bot_alpha[H - fade_h:, 0] = 0.5 + 0.5 * np.cos(np.pi * np.linspace(0, 1, fade_h))
    alpha_final = alpha_final * bot_alpha
    steps.append("cosine_bottom_dissolve")

rgba = Image.fromarray(np.dstack([np.clip(arr_clean, 0, 255).astype(np.uint8), np.clip(alpha_final * 255.0, 0, 255).astype(np.uint8)]), "RGBA")
bbox = rgba.getbbox()
if bbox:
    rgba = rgba.crop(bbox)
rgba.save(out_cut)

if out_sh:
    sh_alpha = (np.array(rgba)[:, :, 3].astype(np.float32) * max(0.1, min(1.0, sh_op))).astype(np.uint8)
    sh_arr = np.zeros((rgba.height, rgba.width, 4), dtype=np.uint8)
    sh_arr[:, :, 0] = 10
    sh_arr[:, :, 1] = 8
    sh_arr[:, :, 2] = 7
    sh_arr[:, :, 3] = sh_alpha
    sh_im = Image.fromarray(sh_arr, "RGBA").filter(ImageFilter.GaussianBlur(sh_blur))
    sh_im.save(out_sh)
    steps.append("cast_shadow_mask")

print(json.dumps({"width": rgba.width, "height": rgba.height, "steps": steps}))
`;
}

/**
 * Executes Zokral's Trimap + Vector Alpha Matting + Color Decontamination + Cast Shadow
 * compositing pipeline (pro-cutout-and-compositing SKILL) cleanly from Node/MCP.
 */
export function runProCutoutComposite(input: ProCutoutInput): ProCutoutResult {
  const mode: CutoutBackgroundMode = input.backgroundMode ?? "quadratic_wall";
  const envHex = normalizeHexColor(input.targetEnvHex ?? "#181614") ?? "#181614";
  const pythonOk = checkPythonImagingAvailable();

  if (!input.inputImagePath?.trim() || !fs.existsSync(path.resolve(input.inputImagePath))) {
    return {
      status: "missing_input",
      reason: `No se encontró la imagen de entrada: ${input.inputImagePath}`,
      background_mode: mode,
      target_env_hex: envHex,
      cutout_png_path: null,
      cast_shadow_png_path: null,
      dimensions: null,
      pipeline_steps_applied: [],
      python3_available: pythonOk,
    };
  }

  if (!pythonOk) {
    return {
      status: "missing_tooling",
      reason: "Se requiere python3 con Pillow y NumPy para ejecutar alpha matting local.",
      background_mode: mode,
      target_env_hex: envHex,
      cutout_png_path: null,
      cast_shadow_png_path: null,
      dimensions: null,
      pipeline_steps_applied: [],
      python3_available: false,
    };
  }

  const absIn = path.resolve(input.inputImagePath);
  const absCut = path.resolve(input.outputCutoutPngPath);
  const absSh = input.outputShadowPngPath?.trim() ? path.resolve(input.outputShadowPngPath) : null;
  fs.mkdirSync(path.dirname(absCut), { recursive: true });
  if (absSh) fs.mkdirSync(path.dirname(absSh), { recursive: true });

  const cfg = {
    inputImagePath: absIn,
    outputCutoutPngPath: absCut,
    outputShadowPngPath: absSh,
    backgroundMode: mode,
    targetEnvHex: envHex,
    bottomFadeRatio: input.bottomFadeRatio ?? 0.16,
    erodePx: input.erodePx ?? 2,
    threshold: input.threshold ?? 25.0,
    castShadowBlurPx: input.castShadowBlurPx ?? 24.0,
    castShadowOpacity: input.castShadowOpacity ?? 0.60,
  };

  const run = spawnSync("python3", ["-c", buildCutoutPythonScript(), JSON.stringify(cfg)], {
    encoding: "utf8",
    timeout: 30_000,
  });

  if (run.status !== 0 || !fs.existsSync(absCut)) {
    return {
      status: "failed",
      reason: `Fallo en cutout pipeline: ${run.stderr?.trim() || "error desconocido"}`,
      background_mode: mode,
      target_env_hex: envHex,
      cutout_png_path: null,
      cast_shadow_png_path: null,
      dimensions: null,
      pipeline_steps_applied: [],
      python3_available: true,
    };
  }

  let dims: { width: number; height: number } | null = null;
  let steps: string[] = [];
  try {
    const parsed = JSON.parse(run.stdout.trim()) as { width: number; height: number; steps: string[] };
    dims = { width: parsed.width, height: parsed.height };
    steps = parsed.steps ?? [];
  } catch {
    // Non-fatal if stdout wasn't pure JSON
  }

  return {
    status: "ready",
    reason: `Recorte profesional '${mode}' generado con ${steps.join(", ")}.`,
    background_mode: mode,
    target_env_hex: envHex,
    cutout_png_path: absCut,
    cast_shadow_png_path: absSh && fs.existsSync(absSh) ? absSh : null,
    dimensions: dims,
    pipeline_steps_applied: steps,
    python3_available: true,
  };
}
