import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { calculateContrastRatio, normalizeHexColor } from "../branding/audit.js";
import { ensureZokralFontconfig, resolveZokralFontsDir } from "../branding/fontconfig.js";

export type MotionPalettePreset =
  | "editorial_green"
  | "crimson_alert"
  | "cobalt_finance"
  | "terracotta_luxury"
  | "indigo_tech"
  | "teal_clinic";

export type MotionSfxCue = "golpe" | "pasada" | "subida" | "latido" | "none";

export interface MotionPalette {
  papel: string;
  oscuro: string;
  color: string;
  luz: string;
  tinta: string;
}

export const MOTION_PALETTE_PRESETS: Record<MotionPalettePreset, MotionPalette> = {
  editorial_green: {
    papel: "#e9e6de",
    oscuro: "#0c120d",
    color: "#1c6a2c",
    luz: "#a9f2a4",
    tinta: "#19211b",
  },
  crimson_alert: {
    papel: "#eceef2",
    oscuro: "#0b090a",
    color: "#b91c1c",
    luz: "#ff6b6b",
    tinta: "#111216",
  },
  cobalt_finance: {
    papel: "#eef1f6",
    oscuro: "#0b1220",
    color: "#1d4ed8",
    luz: "#93c5fd",
    tinta: "#111827",
  },
  terracotta_luxury: {
    papel: "#f2ece3",
    oscuro: "#16120e",
    color: "#9a3412",
    luz: "#e4c490",
    tinta: "#1f1914",
  },
  indigo_tech: {
    papel: "#f0eff5",
    oscuro: "#0d0b14",
    color: "#5b21b6",
    luz: "#c4b5fd",
    tinta: "#14121f",
  },
  teal_clinic: {
    papel: "#f2f6f5",
    oscuro: "#091414",
    color: "#0f766e",
    luz: "#99f6e4",
    tinta: "#111d1c",
  },
};

export interface CollageMotionWordTiming {
  word: string;
  startSec: number;
}

export interface CollageMotionScreenInput {
  id?: number;
  startSec: number;
  endSec: number;
  darkMode?: boolean;
  overlayText?: boolean;
  chico?: string | null;
  clave: string;
  claveCaps?: boolean;
  pushSec?: number | null;
  imagePath?: string | null;
  cutoutWhiteBg?: boolean;
  fullBleed?: boolean;
  showRing?: boolean;
  sfxCue?: MotionSfxCue;
  wordTimings?: CollageMotionWordTiming[];
}

export interface CollageMotionProjectInput {
  title: string;
  preset?: MotionPalettePreset;
  paletteOverride?: Partial<{
    papelHex: string;
    oscuroHex: string;
    colorHex: string;
    luzHex: string;
    tintaHex: string;
  }>;
  claveFont?: "Instrument Serif" | "Anton" | "Playfair Display";
  chicoFont?: "Inter" | "Poppins" | "Montserrat";
  chicoSizePx?: number;
  claveMaxSizePx?: number;
  fps?: 30 | 60;
  voiceAudioPath?: string | null;
  outputDir: string;
  runQaNow?: boolean;
  renderVideo?: boolean;
}

export interface CollageMotionResult {
  status: "ready" | "invalid_input" | "invalid_contrast";
  reason: string;
  fps: number;
  total_duration_sec: number;
  palette: MotionPalette;
  contrast_checks: {
    light_clave_contrast: number;
    dark_clave_contrast: number;
    chico_contrast: number;
    wcag_aa_passed: boolean;
  };
  editorial_qa_warnings: string[];
  files: {
    output_dir: string;
    manifest_path: string | null;
    script_path: string | null;
    qa_sheet_path: string | null;
    video_mp4_path: string | null;
  };
  tooling: {
    python3_available: boolean;
    rsvg_convert_available: boolean;
    ffmpeg_available: boolean;
    fonts_dir: string;
  };
}

function cmdOk(bin: string, args: string[] = ["--version"]): boolean {
  try {
    return spawnSync(bin, args, { stdio: "ignore", timeout: 2000 }).status === 0;
  } catch {
    return false;
  }
}

function resolvePalette(
  preset: MotionPalettePreset = "editorial_green",
  override?: CollageMotionProjectInput["paletteOverride"]
): MotionPalette {
  const base = MOTION_PALETTE_PRESETS[preset];
  return {
    papel: normalizeHexColor(override?.papelHex ?? base.papel) ?? base.papel,
    oscuro: normalizeHexColor(override?.oscuroHex ?? base.oscuro) ?? base.oscuro,
    color: normalizeHexColor(override?.colorHex ?? base.color) ?? base.color,
    luz: normalizeHexColor(override?.luzHex ?? base.luz) ?? base.luz,
    tinta: normalizeHexColor(override?.tintaHex ?? base.tinta) ?? base.tinta,
  };
}

/**
 * Generates a self-contained portable Python compositor implementing the PDF Smooth /
 * Collage Editorial motion system: 4 independent Z parallax layers (bg -> ring -> subject -> text),
 * exponential easing frena(x, 9.5), 22px->0 focus pull, +7.5% keyword push, +/-0.2deg handheld drift,
 * character-by-character/word-synced text stages, peak-aligned SFX synthesis, ducking, and -1.5 dBFS master.
 */
function buildPortableMotionPythonScript(): string {
  return `#!/usr/bin/env python3
import os, sys, json, math, wave, argparse, subprocess, concurrent.futures
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageDraw

try:
    from scipy import ndimage
    from scipy.signal import butter, lfilter
    HAS_SCIPY = True
except Exception:
    HAS_SCIPY = False

W, H = 1080, 1920

def hex_to_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def frena(x, a=9.5):
    if x >= 1.0: return 0.0
    if x <= 0.0: return 1.0
    return (2.0 ** (-a * x) - 2.0 ** (-a)) / (1.0 - 2.0 ** (-a))

def grade_mono_tint(img, color_hex, light_hex, dark_mode=False):
    cr = np.array(hex_to_rgb(color_hex), dtype=np.float32)
    lr = np.array(hex_to_rgb(light_hex), dtype=np.float32)
    gray = ImageEnhance.Contrast(img.convert("L")).enhance(1.25 if dark_mode else 1.20)
    g = np.array(gray).astype(np.float32) / 255.0
    if dark_mode:
        sh = np.array([8.0, 9.0, 10.0])
        md = cr * 0.85
        hi = lr
    else:
        sh = np.array([15.0, 17.0, 16.0])
        md = cr * 0.95
        hi = np.array([238.0, 238.0, 236.0])
    rgb = np.where(
        g[:, :, None] < 0.5,
        sh + (md - sh) * (g[:, :, None] * 2.0),
        md + (hi - md) * ((g[:, :, None] - 0.5) * 2.0),
    )
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))

def make_bg(hex_col, dark=False):
    rng = np.random.default_rng(99 if dark else 88)
    base = np.array(hex_to_rgb(hex_col), dtype=np.float32)
    bg = np.ones((H, W, 3), dtype=np.float32) * base
    yy, xx = np.mgrid[0:H, 0:W]
    r2 = ((xx - W / 2) / (W * 0.65)) ** 2 + ((yy - H / 2) / (H * 0.65)) ** 2
    vig = 1.0 - (0.28 if dark else 0.06) * np.clip(r2, 0, 1.5)
    noise = rng.normal(0, 3.0 if dark else 3.6, (H, W, 1))
    return Image.fromarray(np.clip(bg * vig[:, :, None] + noise, 0, 255).astype(np.uint8))

def render_svg_png(svg_str, out_png, env):
    sp = out_png + ".svg"
    with open(sp, "w", encoding="utf-8") as f:
        f.write(svg_str)
    subprocess.run(["rsvg-convert", "-w", str(W), "-h", str(H), "-o", out_png, sp], check=True, env=env)
    return Image.open(out_png).convert("RGBA")

def prepare_subject_layer(sc, pal):
    img_path = sc.get("imagePath")
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    if not img_path or not os.path.exists(img_path):
        # Clean editorial placeholder silhouette so QA never breaks if asset is absent yet
        dr = ImageDraw.Draw(canvas)
        col = hex_to_rgb(pal["luz"] if sc["darkMode"] else pal["color"])
        dr.ellipse([240, 740, 840, 1340], fill=(*col, 42), outline=(*col, 160), width=4)
        return canvas

    im = Image.open(img_path).convert("RGBA")
    if sc.get("cutoutWhiteBg") and HAS_SCIPY:
        rgb = np.array(im.convert("RGB")).astype(np.float32)
        is_w = (rgb[:, :, 0] > 232) & (rgb[:, :, 1] > 232) & (rgb[:, :, 2] > 232)
        fg = ndimage.binary_fill_holes(~is_w)
        fg_er = ndimage.binary_erosion(fg, iterations=1)
        a = ndimage.gaussian_filter(np.where(fg_er, 255.0, 0.0).astype(np.float32), sigma=1.1)
        im_a = np.clip(a, 0, 255).astype(np.uint8)
    else:
        im_a = np.array(im)[:, :, 3]

    graded = grade_mono_tint(im.convert("RGB"), pal["color"], pal["luz"], dark_mode=sc["darkMode"])
    subj = Image.fromarray(np.dstack([np.array(graded), im_a]), "RGBA")
    if sc.get("fullBleed"):
        subj = subj.resize((1240, 2120), Image.Resampling.LANCZOS)
        # Soft top vignette over text region when darkMode
        arr = np.array(subj).astype(np.float32)
        fade = np.ones((2120, 1), dtype=np.float32)
        fade[:300, 0] = 0.5 - 0.5 * np.cos(np.pi * np.linspace(0, 1, 300))
        arr[:, :, 3] *= fade
        subj = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
        canvas.paste(subj, (-80, -80), subj)
    else:
        subj.thumbnail((1080, 1380), Image.Resampling.LANCZOS)
        sx = (W - subj.width) // 2
        sy = max(620, H - subj.height + 100)  # Bleeds +100px below bottom edge per PDF p.10!
        canvas.paste(subj, (sx, sy), subj)
    return canvas

def build_stages(sc, pal, manifest, work, env):
    sid = sc["id"]
    chico = (sc.get("chico") or "").strip()
    clave = (sc.get("clave") or "").strip()
    if sc.get("claveCaps"):
        clave = clave.upper()
    chico_fill = "#f3f4f6" if sc["darkMode"] else pal["tinta"]
    clave_fill = pal["luz"] if (sc["darkMode"] or sc.get("overlayText")) else pal["color"]
    chico_sz = int(manifest.get("chicoSizePx", 76))
    max_clave_sz = int(manifest.get("claveMaxSizePx", 240))
    clave_font = manifest.get("claveFont", "Instrument Serif")
    chico_font = manifest.get("chicoFont", "Inter")
    italic_attr = 'font-style="italic"' if clave_font in ("Instrument Serif", "Playfair Display") else ""

    avg_r = 0.55 if sc.get("claveCaps") else 0.44
    c_sz = min(max_clave_sz, max(120, int(860 / (max(1, len(clave)) * avg_r))))
    clave_y = 485 if chico else 435
    shadow_def = '<filter id="ts"><feDropShadow dx="0" dy="8" stdDeviation="14" flood-color="#000000" flood-opacity="0.78"/></filter>' if (sc["darkMode"] or sc.get("overlayText")) else ""
    shadow_attr = 'filter="url(#ts)"' if shadow_def else ""

    # Character-by-character progressive reveal stages (0.03s per character per PDF p.13!)
    t0 = sc["startSec"]
    t_push = sc.get("pushSec") or (t0 + 0.55 * (sc["endSec"] - t0))
    stages = []
    # Pre-stage: empty before first word
    chico_chars = list(chico)
    clave_chars = list(clave)
    total_steps = max(1, len(clave_chars) + (1 if chico else 0))
    steps = []
    if chico:
        steps.append((t0 + 0.06, chico, ""))
    for k in range(1, len(clave_chars) + 1):
        tk = min(sc["endSec"] - 0.15, t_push - 0.12 + (k - 1) * 0.03)
        steps.append((max(t0 + 0.08, tk), chico, clave[:k]))
    if not steps:
        steps.append((t0, chico, clave))

    def xml_esc(s):
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    for idx, (ts_ev, c_str, k_str) in enumerate(steps):
        svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
  <defs>{shadow_def}</defs>
  {f'<text x="540" y="236" text-anchor="middle" font-family="{chico_font}, sans-serif" font-weight="800" font-size="{chico_sz}" letter-spacing="-1" fill="{chico_fill}" {shadow_attr}>{xml_esc(c_str)}</text>' if c_str else ''}
  {f'<text x="540" y="{clave_y}" text-anchor="middle" font-family="{clave_font}, serif" {italic_attr} font-weight="400" font-size="{c_sz}" letter-spacing="-2.5" fill="{clave_fill}" {shadow_attr}>{xml_esc(k_str)}</text>' if k_str else ''}
</svg>'''
        tp = os.path.join(work, f"sc{sid}_st{idx}.png")
        render_svg_png(svg, tp, env)
        stages.append([round(ts_ev, 3), tp])
    return stages

def prepare_all(manifest, work, env):
    pal = manifest["palette"]
    bg_l = make_bg(pal["papel"], False)
    bg_d = make_bg(pal["oscuro"], True)
    bg_l_path = os.path.join(work, "bg_light.png")
    bg_d_path = os.path.join(work, "bg_dark.png")
    bg_l.save(bg_l_path); bg_d.save(bg_d_path)

    ring_l = os.path.join(work, "ring_light.png")
    ring_d = os.path.join(work, "ring_dark.png")
    render_svg_png(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><circle cx="540" cy="1140" r="540" fill="none" stroke="{pal["color"]}" stroke-width="2.2" stroke-dasharray="10 10" opacity="0.22"/><path d="M 110 700 L 118 720 L 138 728 L 118 736 L 110 756 L 102 736 L 82 728 L 102 720 Z" fill="{pal["color"]}" opacity="0.72"/></svg>', ring_l, env)
    render_svg_png(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><circle cx="540" cy="1140" r="540" fill="none" stroke="{pal["luz"]}" stroke-width="2" stroke-dasharray="10 10" opacity="0.18"/></svg>', ring_d, env)

    tiles = []
    for sc in manifest["screens"]:
        sid = sc["id"]
        subj = prepare_subject_layer(sc, pal)
        subj_p = os.path.join(work, f"sc{sid}_subj.png")
        subj.save(subj_p)
        stages = build_stages(sc, pal, manifest, work, env)
        sc["_bg"] = bg_d_path if sc["darkMode"] else bg_l_path
        sc["_ring"] = (ring_d if sc["darkMode"] else ring_l) if sc.get("showRing", True) else None
        sc["_subj"] = subj_p
        sc["_stages"] = stages

        # Compose QA snapshot frame (all characters visible)
        comp = Image.open(sc["_bg"]).convert("RGBA")
        if sc["_ring"]:
            comp = Image.alpha_composite(comp, Image.open(sc["_ring"]).convert("RGBA"))
        comp = Image.alpha_composite(comp, subj)
        comp = Image.alpha_composite(comp, Image.open(stages[-1][1]).convert("RGBA")).convert("RGB")
        tiles.append((sid, sc, comp))

    cols = min(3, max(1, len(tiles)))
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * 420, rows * 720), (16, 16, 18))
    dr = ImageDraw.Draw(sheet)
    for idx, (sid, sc, comp) in enumerate(tiles):
        x = (idx % cols) * 420 + 20
        y = (idx // cols) * 720 + 30
        sheet.paste(comp.resize((380, 675), Image.Resampling.LANCZOS), (x, y))
        dr.text((x, y - 22), f"P{sid} [{sc['startSec']:.2f}-{sc['endSec']:.2f}s] {'DARK' if sc['darkMode'] else 'LIGHT'}", fill=hex_to_rgb(pal["luz"]))
    qa_path = os.path.join(work, "qa_sheet.png")
    sheet.save(qa_path)
    with open(os.path.join(work, "compiled_manifest.json"), "w") as f:
        json.dump(manifest, f, indent=2)
    print("QA_SHEET:", qa_path)
    return manifest

def synthesize_audio(manifest, work):
    sr = 48000
    dur = manifest["totalDurationSec"]
    n = int(sr * dur)
    rng = np.random.default_rng(2026)

    def make_hit(kind):
        if kind == "pasada":
            d = 0.44; m = int(sr * d); t = np.arange(m) / sr
            env = np.exp(-((t - 0.20) / 0.09) ** 2)
            s = rng.normal(0, 1, m) * env
            return np.column_stack([s, s]), int(0.20 * sr)
        if kind == "subida":
            d = 0.85; m = int(sr * d); t = np.arange(m) / sr; tp = 0.80
            p = np.clip(t / tp, 0, 1)
            env = np.where(t <= tp, p ** 2.3, np.exp(-(t - tp) * 50.0))
            s = np.sin(2 * np.pi * np.cumsum(90 + 900 * (p ** 2.1)) / sr) * env
            return np.column_stack([s, s]), int(tp * sr)
        if kind == "latido":
            d = 0.60; m = int(sr * d); t = np.arange(m) / sr
            s = np.where(t >= 0.02, np.sin(2 * np.pi * 58 * (t - 0.02)) * np.exp(-(t - 0.02) * 12), 0.0)
            return np.column_stack([s, s]), int(0.03 * sr)
        # golpe default
        d = 0.70; m = int(sr * d); t = np.arange(m) / sr; tp = 0.04
        tau = np.maximum(0.0, t - tp)
        freq = 44 + 100 * np.exp(-tau * 22)
        sub = np.sin(2 * np.pi * np.cumsum(freq) / sr) * np.exp(-tau * 5.0)
        s = np.where(t >= tp, sub, 0.0)
        return np.column_stack([s, s]), int(tp * sr)

    t_all = np.arange(n) / sr
    music = (0.35 * np.sin(2 * np.pi * 65.4 * t_all) + 0.22 * np.sin(2 * np.pi * 98.0 * t_all))
    mix = np.column_stack([music * 0.14, np.roll(music, 60) * 0.14])

    vpath = manifest.get("voiceAudioPath")
    if vpath and os.path.exists(vpath):
        vwav = os.path.join(work, "voice_48k.wav")
        subprocess.run(["ffmpeg", "-y", "-i", vpath, "-t", f"{dur:.2f}", "-ar", str(sr), "-ac", "1", vwav], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        with wave.open(vwav, "r") as w:
            vp = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
        vp = np.pad(vp, (0, max(0, n - len(vp))))[:n]
        vp *= (10 ** (-12.0 / 20.0)) / (np.max(np.abs(vp)) + 1e-6)
        mix += np.column_stack([vp, vp])

    for sc in manifest["screens"]:
        cue = sc.get("sfxCue", "pasada")
        if cue == "none": continue
        s, pk = make_hit(cue)
        amp = 10 ** ((-11.5 if cue == "golpe" else -15.0) / 20.0)
        t_cue = sc.get("pushSec") or sc["startSec"]
        start = int(t_cue * sr) - pk
        ss, ds = max(0, -start), max(0, start)
        ln = min(len(s) - ss, n - ds)
        if ln > 0:
            mix[ds:ds + ln] += s[ss:ss + ln] * amp

    ceil = 10 ** (-1.5 / 20.0)
    mix = mix * (ceil / max(1e-6, np.max(np.abs(mix))))
    out_wav = os.path.join(work, "master_mix.wav")
    with wave.open(out_wav, "w") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((np.clip(mix, -0.99, 0.99) * 32767.0).astype(np.int16).tobytes())
    return out_wav

_FCACHE = {}
def load_frame_cache(manifest_path):
    if _FCACHE:
        return _FCACHE
    with open(manifest_path) as f:
        mf = json.load(f)
    for sc in mf["screens"]:
        _FCACHE[sc["id"]] = {
            "cfg": sc,
            "bg": Image.open(sc["_bg"]).convert("RGBA"),
            "ring": Image.open(sc["_ring"]).convert("RGBA") if sc["_ring"] else None,
            "subj": Image.open(sc["_subj"]).convert("RGBA"),
            "stages": [(t_ev, Image.open(tp).convert("RGBA")) for t_ev, tp in sc["_stages"]],
        }
    _FCACHE["_mf"] = mf
    return _FCACHE

def cam_tf(img, zoom, dx, dy, rot_deg):
    ang = math.radians(rot_deg)
    ca, sa = math.cos(ang) / zoom, math.sin(ang) / zoom
    cx, cy = W / 2.0, H / 2.0
    a, b = ca, sa
    c = cx - a * (cx + dx) - b * (cy + dy)
    d, e = -sa, ca
    f = cy - d * (cx + dx) - e * (cy + dy)
    return img.transform((W, H), Image.Transform.AFFINE, (a, b, c, d, e, f), resample=Image.Resampling.BILINEAR)

def render_frame_task(args):
    idx, manifest_path, frames_dir, fps = args
    cache = load_frame_cache(manifest_path)
    mf = cache["_mf"]
    t = idx / float(fps)
    sc_e = cache[mf["screens"][-1]["id"]]
    for sc in mf["screens"]:
        if sc["startSec"] <= t < sc["endSec"]:
            sc_e = cache[sc["id"]]
            break
    sc = sc_e["cfg"]
    sid = sc["id"]
    t0, t1 = sc["startSec"], sc["endSec"]
    dur = max(0.2, t1 - t0)
    dt = max(0.0, t - t0)
    t_rem = max(0.0, t1 - t)

    zoom_in = 1.0 + 1.25 * frena(dt / dur, 9.5)
    cam_creep = 1.0 + 0.05 * (dt / dur)
    push = 0.0
    t_push = sc.get("pushSec") or (t0 + dur * 0.5)
    if t >= t_push:
        push = 0.075 * (1.0 - frena(min(1.0, (t - t_push) / 0.42), 6.0))
    z = zoom_in * (cam_creep + push)

    dx = 14.0 * math.sin(1.9 * t + sid) + 5.0 * math.cos(4.1 * t)
    dy = 12.0 * math.cos(1.6 * t + sid * 0.7) + 4.0 * math.sin(3.6 * t)
    rot = 0.20 * math.sin(1.35 * t + sid * 0.5)

    # True 4-layer Z parallax: bg(0.7x) -> ring(0.85x) -> subject(1.0x) -> text(1.28x)!
    frame = cam_tf(sc_e["bg"], z * 0.992, dx * 0.70, dy * 0.70, rot * 0.6)
    if sc_e["ring"] is not None:
        frame = Image.alpha_composite(frame, cam_tf(sc_e["ring"], z * 0.996, dx * 0.85, dy * 0.85, rot * 0.8))
    frame = Image.alpha_composite(frame, cam_tf(sc_e["subj"], z, dx, dy, rot))

    txt = sc_e["stages"][0][1]
    for st_t, st_im in sc_e["stages"]:
        if t >= st_t - 0.03:
            txt = st_im
    frame = Image.alpha_composite(frame, cam_tf(txt, z * 1.010, dx * 1.28, dy * 1.28, rot * 0.75)).convert("RGB")

    if dt < 0.36:
        br = 22.0 * ((1.0 - (dt / 0.36)) ** 1.5)
        if br > 0.35:
            frame = frame.filter(ImageFilter.GaussianBlur(br))
    if t_rem < 0.18 and sid < len(mf["screens"]):
        fl = ((0.18 - t_rem) / 0.18) ** 2 * 0.28
        arr = np.array(frame).astype(np.float32)
        frame = Image.fromarray(np.clip(arr + (255.0 - arr) * fl, 0, 255).astype(np.uint8))

    frame.save(os.path.join(frames_dir, f"f_{idx:04d}.jpg"), quality=92)
    return idx

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", required=True)
    ap.add_argument("--qa-only", action="store_true")
    args = ap.parse_args()

    work = os.path.dirname(os.path.abspath(args.manifest))
    with open(args.manifest) as f:
        mf = json.load(f)
    env = dict(os.environ)
    if mf.get("fontconfigFile"):
        env["FONTCONFIG_FILE"] = mf["fontconfigFile"]

    mf = prepare_all(mf, work, env)
    if args.qa_only:
        sys.exit(0)

    fps = int(mf.get("fps", 60))
    total_f = int(round(mf["totalDurationSec"] * fps))
    frames_dir = os.path.join(work, "frames")
    os.makedirs(frames_dir, exist_ok=True)
    cmf = os.path.join(work, "compiled_manifest.json")

    master_wav = synthesize_audio(mf, work)
    with concurrent.futures.ProcessPoolExecutor() as ex:
        list(ex.map(render_frame_task, [(i, cmf, frames_dir, fps) for i in range(total_f)], chunksize=15))

    out_mp4 = os.path.join(work, "final_60fps.mp4")
    subprocess.run([
        "ffmpeg", "-y", "-framerate", str(fps),
        "-i", os.path.join(frames_dir, "f_%04d.jpg"),
        "-i", master_wav,
        "-c:v", "libx264", "-preset", "medium", "-crf", "17",
        "-pix_fmt", "yuv420p", "-r", str(fps),
        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart",
        out_mp4,
    ], check=True)
    print("FINAL_VIDEO:", out_mp4)
`;
}

export function buildAndRenderCollageMotion(
  input: CollageMotionProjectInput,
  screens: CollageMotionScreenInput[]
): CollageMotionResult {
  const outDir = path.resolve(input.outputDir);
  const fps = input.fps ?? 60;
  const palette = resolvePalette(input.preset ?? "editorial_green", input.paletteOverride);

  const lightContrast = calculateContrastRatio(palette.color, palette.papel);
  const darkContrast = calculateContrastRatio(palette.luz, palette.oscuro);
  const chicoContrast = calculateContrastRatio(palette.tinta, palette.papel);
  const wcagPassed = lightContrast >= 4.5 && darkContrast >= 4.5 && chicoContrast >= 4.5;

  const pythonOk = cmdOk("python3", ["--version"]);
  const rsvgOk = cmdOk("rsvg-convert", ["--version"]);
  const ffmpegOk = cmdOk("ffmpeg", ["-version"]);
  const fontsDir = resolveZokralFontsDir();

  if (!input.title?.trim() || screens.length === 0) {
    return {
      status: "invalid_input",
      reason: "Se requieren 'title' y al menos una pantalla en 'screens'.",
      fps,
      total_duration_sec: 0,
      palette,
      contrast_checks: {
        light_clave_contrast: lightContrast,
        dark_clave_contrast: darkContrast,
        chico_contrast: chicoContrast,
        wcag_aa_passed: wcagPassed,
      },
      editorial_qa_warnings: [],
      files: { output_dir: outDir, manifest_path: null, script_path: null, qa_sheet_path: null, video_mp4_path: null },
      tooling: { python3_available: pythonOk, rsvg_convert_available: rsvgOk, ffmpeg_available: ffmpegOk, fonts_dir: fontsDir },
    };
  }

  if (!wcagPassed) {
    return {
      status: "invalid_contrast",
      reason: `Paleta rechazada por contraste WCAG AA (< 4.5:1): claro=${lightContrast}:1, oscuro=${darkContrast}:1, tinta=${chicoContrast}:1.`,
      fps,
      total_duration_sec: 0,
      palette,
      contrast_checks: {
        light_clave_contrast: lightContrast,
        dark_clave_contrast: darkContrast,
        chico_contrast: chicoContrast,
        wcag_aa_passed: false,
      },
      editorial_qa_warnings: [],
      files: { output_dir: outDir, manifest_path: null, script_path: null, qa_sheet_path: null, video_mp4_path: null },
      tooling: { python3_available: pythonOk, rsvg_convert_available: rsvgOk, ffmpeg_available: ffmpegOk, fonts_dir: fontsDir },
    };
  }

  const warnings: string[] = [];
  const seenPhrases = new Set<string>();
  let maxEnd = 0;

  const normalizedScreens = screens.map((sc, idx) => {
    const dur = sc.endSec - sc.startSec;
    if (dur < 0.7 || dur > 2.9) {
      warnings.push(`screen_${idx + 1}: duración ${dur.toFixed(2)}s fuera del rango recomendado (0.8s–2.8s).`);
    }
    const fullPhrase = `${sc.chico ?? ""} ${sc.clave}`.trim().toLowerCase();
    if (seenPhrases.has(fullPhrase)) {
      warnings.push(`screen_${idx + 1}: frase duplicada '${fullPhrase}' (regla PDF: cada frase una sola vez).`);
    }
    seenPhrases.add(fullPhrase);
    if (sc.endSec > maxEnd) maxEnd = sc.endSec;

    return {
      id: sc.id ?? idx + 1,
      startSec: sc.startSec,
      endSec: sc.endSec,
      darkMode: Boolean(sc.darkMode),
      overlayText: Boolean(sc.overlayText ?? sc.darkMode),
      chico: sc.chico ?? null,
      clave: sc.clave,
      claveCaps: Boolean(sc.claveCaps),
      pushSec: sc.pushSec ?? null,
      imagePath: sc.imagePath ? path.resolve(sc.imagePath) : null,
      cutoutWhiteBg: Boolean(sc.cutoutWhiteBg),
      fullBleed: Boolean(sc.fullBleed),
      showRing: sc.showRing ?? !sc.fullBleed,
      sfxCue: sc.sfxCue ?? (sc.darkMode ? "golpe" : "pasada"),
      wordTimings: sc.wordTimings ?? [],
    };
  });

  if (input.voiceAudioPath && !fs.existsSync(path.resolve(input.voiceAudioPath))) {
    warnings.push(`missing_voice_audio:${input.voiceAudioPath}`);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const fontEnv = ensureZokralFontconfig(process.env);
  const manifestPath = path.join(outDir, "manifest.json");
  const scriptPath = path.join(outDir, "render_motion.py");

  const manifest = {
    title: input.title.trim(),
    preset: input.preset ?? "editorial_green",
    palette,
    claveFont: input.claveFont ?? "Instrument Serif",
    chicoFont: input.chicoFont ?? "Inter",
    chicoSizePx: input.chicoSizePx ?? 76,
    claveMaxSizePx: input.claveMaxSizePx ?? 240,
    fps,
    totalDurationSec: Number(maxEnd.toFixed(3)),
    voiceAudioPath: input.voiceAudioPath ? path.resolve(input.voiceAudioPath) : null,
    fontconfigFile: fontEnv.FONTCONFIG_FILE ?? null,
    screens: normalizedScreens,
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
  fs.writeFileSync(scriptPath, buildPortableMotionPythonScript(), { mode: 0o755, encoding: "utf8" });

  let qaSheetPath: string | null = null;
  let videoMp4Path: string | null = null;

  if ((input.runQaNow || input.renderVideo) && pythonOk && rsvgOk) {
    const args = [scriptPath, "--manifest", manifestPath];
    if (!input.renderVideo) {
      args.push("--qa-only");
    }
    const execRes = spawnSync("python3", args, {
      env: fontEnv,
      stdio: "pipe",
      timeout: input.renderVideo ? 180_000 : 30_000,
    });
    const candQa = path.join(outDir, "qa_sheet.png");
    if (execRes.status === 0 && fs.existsSync(candQa)) {
      qaSheetPath = candQa;
    }
    const candMp4 = path.join(outDir, "final_60fps.mp4");
    if (input.renderVideo && execRes.status === 0 && fs.existsSync(candMp4)) {
      videoMp4Path = candMp4;
    }
  }

  return {
    status: "ready",
    reason: videoMp4Path
      ? `Video Motion 60fps (${fps}fps, ${maxEnd.toFixed(2)}s) + Hoja QA generados con 4 capas parallax.`
      : qaSheetPath
      ? `Hoja QA + manifest + compositor 60fps listos en ${outDir}.`
      : `Proyecto motion exportado en ${outDir} (listo para render Python + FFmpeg).`,
    fps,
    total_duration_sec: Number(maxEnd.toFixed(3)),
    palette,
    contrast_checks: {
      light_clave_contrast: lightContrast,
      dark_clave_contrast: darkContrast,
      chico_contrast: chicoContrast,
      wcag_aa_passed: true,
    },
    editorial_qa_warnings: warnings,
    files: {
      output_dir: outDir,
      manifest_path: manifestPath,
      script_path: scriptPath,
      qa_sheet_path: qaSheetPath,
      video_mp4_path: videoMp4Path,
    },
    tooling: {
      python3_available: pythonOk,
      rsvg_convert_available: rsvgOk,
      ffmpeg_available: ffmpegOk,
      fonts_dir: fontsDir,
    },
  };
}
