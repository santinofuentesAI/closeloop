import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { calculateContrastRatio, normalizeHexColor } from "../branding/audit.js";
import { ensureZokralFontconfig } from "../branding/fontconfig.js";

export type ProAdStyleArchetype =
  | "dark_gourmet"
  | "organic_split_arrow"
  | "ranking_best_sellers"
  | "organic_promo_frame"
  | "retail_high_contrast"
  | "editorial_prestige"
  | "iconic_minimal_metaphor"
  | "cgi_splash_hero"
  | "split_portrait_brand_block"
  | "depth_watermark_hero"
  | "vintage_midcentury"
  | "editorial_collage"
  | "viral_hook_bold"
  | "mixed_media_doodle";

export type AdCanvasFormat = "4:5" | "1:1" | "9:16" | "16:9";

export interface AdRankingItem {
  rank: number;
  title: string;
  description: string;
  priceText: string;
  imageUri?: string | null;
}

export interface AdDesignStudioInput {
  archetype: ProAdStyleArchetype;
  format?: AdCanvasFormat;
  brandName?: string | null;
  eyebrow?: string | null;
  headline: string;
  subheadline?: string | null;
  priceText?: string | null;
  priceSubtext?: string | null;
  badgeText?: string | null;
  ctaText?: string | null;
  contactLine?: string | null;
  addressLine?: string | null;
  socialHandle?: string | null;
  heroImageUri?: string | null;
  rankingItems?: AdRankingItem[];
  paletteOverride?: {
    backgroundHex?: string;
    surfaceHex?: string;
    inkHex?: string;
    accentHex?: string;
    secondaryAccentHex?: string;
  };
  outputSvgPath?: string | null;
  outputPngPath?: string | null;
  /** Optional 35mm monochrome analog film grain sigma (e.g., 3.2) applied to exported PNG */
  grainStrength?: number | null;
}

export interface MultiLayerProtocolNode {
  layer_id: string;
  role: "background" | "shape" | "photo" | "typography" | "badge" | "cta" | "arrow";
  x: number;
  y: number;
  width: number;
  height: number;
  z_index: number;
  editable_field?: string;
}

export interface AdDesignStudioResult {
  status: "ready" | "invalid_input" | "invalid_contrast";
  reason: string;
  archetype: ProAdStyleArchetype;
  canvas: { width: number; height: number; format: AdCanvasFormat };
  palette: {
    background: string;
    surface: string;
    ink: string;
    accent: string;
    secondary_accent: string;
  };
  contrast_check: {
    headline_contrast: number;
    wcag_aa_passed: boolean;
  };
  spatial_checks: {
    collisions_detected: string[];
    safe_margin_ok: boolean;
  };
  /** CreatiPoster + OpenDesign inspired editable layer protocol JSON */
  layer_protocol: MultiLayerProtocolNode[];
  /** 7-Component zero-text photo prompt (AI-Visual-Prompt-Cookbook pattern) */
  clean_photo_prompt_7_components: string;
  svg_markup: string;
  written_svg_path: string | null;
  written_png_path: string | null;
  rsvg_convert_available: boolean;
  grain_applied?: boolean;
}

const CANVAS_DIMS: Record<AdCanvasFormat, { width: number; height: number }> = {
  "4:5": { width: 1080, height: 1350 },
  "1:1": { width: 1080, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
};

const DEFAULT_PALETTES: Record<
  ProAdStyleArchetype,
  { background: string; surface: string; ink: string; accent: string; secondary: string }
> = {
  dark_gourmet: {
    background: "#0E0E0E",
    surface: "#1A1614",
    ink: "#FFFFFF",
    accent: "#F97316",
    secondary: "#FACC15",
  },
  organic_split_arrow: {
    background: "#7C2D12",
    surface: "#D97706",
    ink: "#FEF3C7",
    accent: "#2B140C",
    secondary: "#FFFFFF",
  },
  ranking_best_sellers: {
    background: "#DCE9FA",
    surface: "#FAF8F2",
    ink: "#18181B",
    accent: "#F4A7B9",
    secondary: "#F5E9D3",
  },
  organic_promo_frame: {
    background: "#FACC15",
    surface: "#332117",
    ink: "#FFFFFF",
    accent: "#FACC15",
    secondary: "#FEF08A",
  },
  retail_high_contrast: {
    background: "#FACC15",
    surface: "#FFFFFF",
    ink: "#111111",
    accent: "#DC2626",
    secondary: "#FFFFFF",
  },
  editorial_prestige: {
    background: "#1D1B1A",
    surface: "#252321",
    ink: "#C9AD82",
    accent: "#F5F2EB",
    secondary: "#A69375",
  },
  iconic_minimal_metaphor: {
    background: "#B80F0A",
    surface: "#8C0906",
    ink: "#FFFFFF",
    accent: "#F5F2EB",
    secondary: "#2B0302",
  },
  cgi_splash_hero: {
    background: "#003B8E",
    surface: "#001438",
    ink: "#FFFFFF",
    accent: "#E11D48",
    secondary: "#93C5FD",
  },
  split_portrait_brand_block: {
    background: "#111111",
    surface: "#C40C14",
    ink: "#FFFFFF",
    accent: "#111111",
    secondary: "#FDE8E8",
  },
  depth_watermark_hero: {
    background: "#A60B12",
    surface: "#5C0408",
    ink: "#FFFFFF",
    accent: "#FFFFFF",
    secondary: "#F8D7DA",
  },
  vintage_midcentury: {
    background: "#323230",
    surface: "#262624",
    ink: "#EADCB6",
    accent: "#CEA21C",
    secondary: "#1C1B1A",
  },
  editorial_collage: {
    background: "#B89772",
    surface: "#F5F1E8",
    ink: "#1B1917",
    accent: "#991B1B",
    secondary: "#D97706",
  },
  viral_hook_bold: {
    background: "#121318",
    surface: "#FF4D3D",
    ink: "#FFFFFF",
    accent: "#B7F34D",
    secondary: "#1D39C4",
  },
  mixed_media_doodle: {
    background: "#F4F1EA",
    surface: "#E5DEC9",
    ink: "#141413",
    accent: "#E11D48",
    secondary: "#2563EB",
  },
};

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** OpenDesign-inspired auto-fit font sizing so text never clips or overflows bounds. */
export function autoFitFontSize(
  text: string,
  maxWidthPx: number,
  maxFontPx: number,
  minFontPx: number,
  avgCharWidthRatio = 0.56
): number {
  const len = Math.max(1, text.trim().length);
  const ideal = Math.floor(maxWidthPx / (len * avgCharWidthRatio));
  return Math.max(minFontPx, Math.min(maxFontPx, ideal));
}

function splitIntoBalancedLines(text: string, maxLines = 2, maxCharsPerLine = 16): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1 || text.trim().length <= maxCharsPerLine) {
    return [text.trim()];
  }
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine || lines.length === maxLines - 1) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

/** Builds a crisp starburst polygon path (e.g. 22 points for authentic LATAM promo stickers). */
function starburstPoints(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  spikes = 22
): string {
  const pts: string[] = [];
  const step = Math.PI / spikes;
  for (let i = 0; i < spikes * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * step - Math.PI / 2;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
  }
  return pts.join(" ");
}

/**
 * Renders curved arc text using deterministic trigonometric character placement
 * so it works identically in librsvg (rsvg-convert), browsers, and vector editors.
 */
function renderCurvedArcText(
  text: string,
  cx: number,
  cy: number,
  radius: number,
  startAngleDeg: number,
  endAngleDeg: number,
  fontSize: number,
  fill: string
): string {
  const chars = [...text.toUpperCase()];
  if (chars.length === 0) return "";
  const span = endAngleDeg - startAngleDeg;
  const step = chars.length > 1 ? span / (chars.length - 1) : 0;
  return chars
    .map((ch, idx) => {
      const deg = startAngleDeg + idx * step;
      const rad = ((deg - 90) * Math.PI) / 180;
      const x = cx + Math.cos(rad) * radius;
      const y = cy + Math.sin(rad) * radius;
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" transform="rotate(${deg.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" font-family="Noto Sans, sans-serif" font-size="${fontSize}" font-weight="800" fill="${fill}">${escapeXml(ch)}</text>`;
    })
    .join("\n  ");
}

function resolveImageDataUri(uriOrPath: string | null | undefined): string | null {
  if (!uriOrPath || !uriOrPath.trim()) return null;
  const trimmed = uriOrPath.trim();
  if (trimmed.startsWith("data:image/")) return trimmed;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (fs.existsSync(trimmed)) {
    const ext = path.extname(trimmed).toLowerCase();
    const mime =
      ext === ".png"
        ? "image/png"
        : ext === ".webp"
        ? "image/webp"
        : "image/jpeg";
    const buf = fs.readFileSync(trimmed);
    return `data:${mime};base64,${buf.toString("base64")}`;
  }
  return null;
}

function checkRsvgAvailable(): boolean {
  try {
    const res = spawnSync("rsvg-convert", ["--version"], { stdio: "ignore", timeout: 1500 });
    return res.status === 0;
  } catch {
    return false;
  }
}

function buildCleanPhotoPrompt(input: AdDesignStudioInput, format: AdCanvasFormat): string {
  const subject = input.headline.trim();
  const basePrompts: Record<ProAdStyleArchetype, string> = {
    dark_gourmet: `${format} commercial studio food photograph of ${subject} placed in the LOWER 55% of the frame; warm directional side-lighting catching golden crust highlights; pure smooth matte charcoal-black negative space (#0E0E0E) across the UPPER 45% for typography; 85mm f/2.8 shallow depth of field; STRICT RULE: ZERO text, ZERO logos, ZERO prices, ZERO watermarks.`,
    organic_split_arrow: `${format} 90-degree overhead flat-lay commercial studio photograph of ${subject} in a round matte black ceramic bowl centered cleanly over a solid matte warm terracotta backdrop (#7C2D12) with soft grounded studio shadow; crisp glossy appetizing colors; STRICT RULE: ZERO text, ZERO logos, ZERO watermarks.`,
    ranking_best_sellers: `${format} high-key commercial studio overhead flat-lay of 3 artisan hero products for ${subject} spaced cleanly apart on solid off-white cream (#FAF8F2) with soft natural studio shadows for clean cutout isolation; STRICT RULE: ZERO text, ZERO labels, ZERO watermarks.`,
    organic_promo_frame: `${format} eye-level hero commercial studio photograph of ${subject} centered against a seamless matte dark espresso-brown backdrop (#332117) with warm rim lighting and soft grounded contact shadow; 85mm commercial lens; STRICT RULE: ZERO text, ZERO logos, ZERO watermarks.`,
    retail_high_contrast: `${format} bright commercial product studio cutout photograph of ${subject} evenly lit with softboxes on clean light neutral background for seamless isolation; ultra-sharp appetizing texture; STRICT RULE: ZERO text, ZERO stickers, ZERO watermarks.`,
    editorial_prestige: `${format} architectural/editorial low-angle wide photograph of ${subject} spanning edge-to-edge across the entire bottom edge with dramatic warm bronze chiaroscuro lighting against a solid uniform dark charcoal sky (#1D1B1A), ready for depth-overlap cutout in front of oversized serif typography; STRICT RULE: ZERO text, ZERO watermarks.`,
    iconic_minimal_metaphor: `${format} Cannes Lions minimalist studio campaign photograph of a single hero ${subject} centered cleanly on a pure seamless solid brand-color studio backdrop (#B80F0A) casting one dramatic sharp conceptual shadow on the wall behind it, leaving 78% ultra-clean negative space; 85mm commercial lens, crisp rim light; STRICT RULE: ZERO text, ZERO stickers, ZERO watermarks.`,
    cgi_splash_hero: `${format} 1/4000s high-speed macro studio beverage/product photograph of ${subject} tilted dynamically at -10 degrees covered in icy micro-condensation droplets with an explosive frozen liquid splash and floating crystal ice cubes against a deep radial monochromatic navy-blue studio backdrop (#003B8E to #001438) with dual lateral rim lights; STRICT RULE: ZERO text, ZERO watermarks.`,
    split_portrait_brand_block: `${format} raw candid editorial close-up lifestyle portrait of a real person genuinely enjoying ${subject} bathed in warm natural sunlight, authentic skin texture and film grain, framed tightly to fill 100% of the left vertical half of the composition with zero stock-photo pose; STRICT RULE: ZERO text, ZERO logos, ZERO watermarks.`,
    depth_watermark_hero: `${format} dramatic shallow depth-of-field studio photograph (50mm f/1.8) of a human hand holding chilled ${subject} razor-sharp in the center foreground with specular condensation highlights, cleanly isolated on a deep rich crimson backdrop (#A60B12) for three-plane blurred background typography depth; STRICT RULE: ZERO text, ZERO watermarks.`,
    vintage_midcentury: `${format} contemporary mid-century editorial risograph/screenprint illustration of ${subject} in dynamic foreshortened perspective using strictly flat 3-ink palette (#323230 charcoal, #CEA21C mustard gold, #EADCB6 bone cream) with bold hand-inked lines on flat solid #323230 backdrop; ZERO gradients, ZERO text, ZERO watermarks.`,
    editorial_collage: `${format} tactile editorial photo of ${subject} evenly lit against neutral studio background ready for torn-paper collage compositing over warm kraft cardboard (#B89772) with crisp organic shadows; STRICT RULE: ZERO text, ZERO stickers, ZERO watermarks.`,
    viral_hook_bold: `${format} ultra-high-contrast editorial close-up of ${subject} against a dark moody background (#121318), expressive eye contact or iconic action silhouette leaving clean bold top/left area for 1-3 word Neo-Bauhaus hook; STRICT RULE: ZERO text, ZERO watermarks.`,
    mixed_media_doodle: `${format} crisp sun-drenched outdoor lifestyle commercial photograph of ${subject} in natural daylight with clean breathing room around edges for black brush-ink 3D doodle illustration wrapping behind and around the product; STRICT RULE: ZERO text, ZERO watermarks.`,
  };
  return basePrompts[input.archetype];
}

const INTENTIONAL_OVERLAP_PAIRS = new Set([
  "editorial_headline_behind<>editorial_subject_depth_overlap",
  "blurred_watermark<>sharp_foreground_hero",
  "hero_photo<>price_starburst",
  "ribbon<>headline",
  "vintage_monolith<>vintage_subject_cutout",
]);

function boxesIntersect(a: MultiLayerProtocolNode, b: MultiLayerProtocolNode): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/** Real spatial bounding-box collision and margin verification (PosterLLaVA guard). */
export function evaluateSpatialChecks(
  layers: MultiLayerProtocolNode[],
  canvasW: number,
  canvasH: number,
  format: AdCanvasFormat
): { collisions_detected: string[]; safe_margin_ok: boolean } {
  const collisions: string[] = [];
  let safeMarginOk = true;
  const minSideMargin = Math.round(canvasW * 0.025);

  const checkLayers = layers.filter(
    (l) => l.role === "typography" || l.role === "badge" || l.role === "cta"
  );

  for (const l of checkLayers) {
    if (l.layer_id === "blurred_watermark") continue;
    if (l.x < minSideMargin || l.x + l.width > canvasW - minSideMargin || l.y < 0 || l.y + l.height > canvasH) {
      safeMarginOk = false;
      collisions.push(`margin_overflow:${l.layer_id}`);
    }
    if (format === "9:16" && (l.y < 140 || l.y + l.height > canvasH - 180)) {
      if (l.role === "typography" || l.role === "cta") {
        collisions.push(`safe_zone_9x16_risk:${l.layer_id}`);
      }
    }
  }

  for (let i = 0; i < checkLayers.length; i += 1) {
    for (let j = i + 1; j < checkLayers.length; j += 1) {
      const a = checkLayers[i]!;
      const b = checkLayers[j]!;
      const pairA = `${a.layer_id}<>${b.layer_id}`;
      const pairB = `${b.layer_id}<>${a.layer_id}`;
      if (INTENTIONAL_OVERLAP_PAIRS.has(pairA) || INTENTIONAL_OVERLAP_PAIRS.has(pairB)) {
        continue;
      }
      if (boxesIntersect(a, b)) {
        collisions.push(`collision:${pairA}`);
      }
    }
  }

  return { collisions_detected: collisions, safe_margin_ok: safeMarginOk };
}

function applyMonochromeFilmGrain(pngPath: string, sigma: number): boolean {
  const clamped = Math.max(0.5, Math.min(8.0, sigma));
  const script = [
    "import sys, numpy as np",
    "from PIL import Image",
    "p, s = sys.argv[1], float(sys.argv[2])",
    "arr = np.array(Image.open(p).convert('RGB')).astype(np.float32)",
    "rng = np.random.default_rng(77)",
    "noise = rng.normal(0.0, s, (arr.shape[0], arr.shape[1], 1))",
    "Image.fromarray(np.clip(arr + noise, 0, 255).astype(np.uint8)).save(p)",
  ].join("\n");
  try {
    const res = spawnSync("python3", ["-c", script, pngPath, String(clamped)], {
      stdio: "ignore",
      timeout: 8000,
    });
    return res.status === 0;
  } catch {
    return false;
  }
}

/**
 * Generates an agency-grade, multi-layer Anti-AI-Slop advertising graphic combining:
 * - CreatiPoster editable JSON layer protocol
 * - OpenDesign variable binding & auto-fit font scaling
 * - PosterLLaVA spatial bounding checks + WCAG AA contrast verification
 * - Deterministic SVG + optional rsvg-convert PNG rendering
 */
export function renderProAdDesignStudio(input: AdDesignStudioInput): AdDesignStudioResult {
  const headline = input.headline?.trim() ?? "";
  const format: AdCanvasFormat = input.format ?? (input.archetype === "editorial_prestige" ? "16:9" : "4:5");
  const { width: W, height: H } = CANVAS_DIMS[format];
  const basePal = DEFAULT_PALETTES[input.archetype];
  const palette = {
    background: normalizeHexColor(input.paletteOverride?.backgroundHex ?? basePal.background) ?? basePal.background,
    surface: normalizeHexColor(input.paletteOverride?.surfaceHex ?? basePal.surface) ?? basePal.surface,
    ink: normalizeHexColor(input.paletteOverride?.inkHex ?? basePal.ink) ?? basePal.ink,
    accent: normalizeHexColor(input.paletteOverride?.accentHex ?? basePal.accent) ?? basePal.accent,
    secondary_accent:
      normalizeHexColor(input.paletteOverride?.secondaryAccentHex ?? basePal.secondary) ?? basePal.secondary,
  };

  if (!headline) {
    return {
      status: "invalid_input",
      reason: "El titular (headline) es obligatorio para generar la pieza publicitaria.",
      archetype: input.archetype,
      canvas: { width: W, height: H, format },
      palette,
      contrast_check: { headline_contrast: 0, wcag_aa_passed: false },
      spatial_checks: { collisions_detected: [], safe_margin_ok: false },
      layer_protocol: [],
      clean_photo_prompt_7_components: "",
      svg_markup: "",
      written_svg_path: null,
      written_png_path: null,
      rsvg_convert_available: checkRsvgAvailable(),
    };
  }

  const headlineSurface =
    input.archetype === "ranking_best_sellers" ||
    input.archetype === "organic_promo_frame" ||
    input.archetype === "split_portrait_brand_block" ||
    input.archetype === "editorial_collage"
      ? palette.surface
      : palette.background;
  const headlineContrast = calculateContrastRatio(palette.ink, headlineSurface);
  const wcagPassed = headlineContrast >= 4.5;

  const heroUri = resolveImageDataUri(input.heroImageUri);
  const layers: MultiLayerProtocolNode[] = [];
  const defs: string[] = [
    `<filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">`,
    `  <feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#000000" flood-opacity="0.42" />`,
    `</filter>`,
    `<filter id="hardBadgeShadow" x="-20%" y="-20%" width="140%" height="140%">`,
    `  <feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#000000" flood-opacity="0.48" />`,
    `</filter>`,
  ];
  const bodyParts: string[] = [];

  if (input.archetype === "dark_gourmet") {
    // Ref A: Docena de Empanadas / Parrilla Nocturna (Pass 2 optical polish)
    layers.push({ layer_id: "bg", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });
    bodyParts.push(`<rect width="${W}" height="${H}" fill="${palette.background}" />`);

    if (heroUri) {
      const photoY = Math.round(H * 0.14);
      const photoH = Math.round(H * 0.80);
      defs.push(
        `<linearGradient id="topFade" x1="0" y1="0" x2="0" y2="1">`,
        `  <stop offset="0%" stop-color="${palette.background}" stop-opacity="1" />`,
        `  <stop offset="28%" stop-color="${palette.background}" stop-opacity="0.92" />`,
        `  <stop offset="48%" stop-color="${palette.background}" stop-opacity="0" />`,
        `  <stop offset="82%" stop-color="${palette.background}" stop-opacity="0.08" />`,
        `  <stop offset="96%" stop-color="${palette.background}" stop-opacity="0.92" />`,
        `  <stop offset="100%" stop-color="${palette.background}" stop-opacity="1" />`,
        `</linearGradient>`
      );
      bodyParts.push(
        `<image href="${heroUri}" x="0" y="${photoY}" width="${W}" height="${photoH}" preserveAspectRatio="xMidYMid slice" />`,
        `<rect x="0" y="${photoY - 6}" width="${W}" height="${photoH + 12}" fill="url(#topFade)" />`
      );
      layers.push({ layer_id: "hero_photo", role: "photo", x: 0, y: photoY, width: W, height: photoH, z_index: 1, editable_field: "heroImageUri" });
    }

    // Angled top ribbon
    if (input.eyebrow) {
      bodyParts.push(
        `<g transform="rotate(-2.2 ${W / 2} 76)">`,
        `  <rect x="-40" y="38" width="${W + 80}" height="74" fill="${palette.accent}" />`,
        `  <text x="${W / 2}" y="90" text-anchor="middle" font-family="Open Sans Condensed, Noto Sans, sans-serif" font-size="38" font-weight="800" letter-spacing="7" fill="#FFFFFF">${escapeXml(input.eyebrow.toUpperCase())}</text>`,
        `</g>`
      );
      layers.push({ layer_id: "ribbon", role: "shape", x: 0, y: 38, width: W, height: 74, z_index: 2, editable_field: "eyebrow" });
    }

    // Massive condensed sculptural headline (tight leading 0.88)
    const lines = splitIntoBalancedLines(headline.toUpperCase(), 2, 13);
    const maxLine = lines.reduce((a, b) => (a.length >= b.length ? a : b), "");
    const hSize = autoFitFontSize(maxLine, W - 96, 144, 78, 0.49);
    const startY = input.eyebrow ? 276 : 210;
    lines.forEach((line, idx) => {
      bodyParts.push(
        `<text x="${W / 2}" y="${startY + idx * Math.round(hSize * 0.88)}" text-anchor="middle" font-family="Open Sans Condensed, Noto Sans Black, sans-serif" font-size="${hSize}" font-weight="900" letter-spacing="-1.5" fill="${palette.ink}" filter="url(#softShadow)">${escapeXml(line)}</text>`
      );
    });
    layers.push({ layer_id: "headline", role: "typography", x: 48, y: startY - hSize, width: W - 96, height: lines.length * hSize, z_index: 3, editable_field: "headline" });

    // Starburst price badge biting upper-left edge of the food board
    if (input.priceText) {
      const bx = 236;
      const by = Math.round(H * 0.54);
      const pSize = autoFitFontSize(input.priceText, 260, 78, 42, 0.54);
      bodyParts.push(
        `<g transform="rotate(-8 ${bx} ${by})" filter="url(#hardBadgeShadow)">`,
        `  <polygon points="${starburstPoints(bx, by, 166, 146, 24)}" fill="${palette.accent}" />`,
        `  <circle cx="${bx}" cy="${by}" r="134" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-dasharray="6 6" opacity="0.6" />`,
        ...(input.priceSubtext
          ? [
              `<text x="${bx}" y="${by - 32}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="22" font-weight="800" letter-spacing="2.5" fill="#FFF7ED">${escapeXml(input.priceSubtext.toUpperCase())}</text>`,
              `<text x="${bx}" y="${by + 38}" text-anchor="middle" font-family="Open Sans Condensed, Noto Sans Black, sans-serif" font-size="${pSize}" font-weight="900" fill="#FFFFFF">${escapeXml(input.priceText)}</text>`,
            ]
          : [
              `<text x="${bx}" y="${by + Math.round(pSize * 0.34)}" text-anchor="middle" font-family="Open Sans Condensed, Noto Sans Black, sans-serif" font-size="${pSize}" font-weight="900" fill="#FFFFFF">${escapeXml(input.priceText)}</text>`,
            ]),
        `</g>`
      );
      layers.push({ layer_id: "price_starburst", role: "badge", x: bx - 166, y: by - 166, width: 332, height: 332, z_index: 4, editable_field: "priceText" });
    }

    // Bottom CTA pill cleanly anchored below food board over dark vignette
    const ctaY = H - 172;
    if (input.ctaText) {
      bodyParts.push(
        `<rect x="${W / 2 - 246}" y="${ctaY}" width="492" height="72" rx="36" fill="${palette.accent}" filter="url(#softShadow)" />`,
        `<text x="${W / 2}" y="${ctaY + 47}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="30" font-weight="800" letter-spacing="2.5" fill="#FFFFFF">${escapeXml(input.ctaText.toUpperCase())}</text>`
      );
      layers.push({ layer_id: "cta_pill", role: "cta", x: W / 2 - 246, y: ctaY, width: 492, height: 72, z_index: 5, editable_field: "ctaText" });
    }
    if (input.contactLine) {
      bodyParts.push(
        `<text x="${W / 2}" y="${H - 46}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="36" font-weight="800" letter-spacing="2.5" fill="#FFFFFF">${escapeXml(input.contactLine)}</text>`
      );
    }
  } else if (input.archetype === "organic_split_arrow") {
    // Ref B: Nuevo ¡Plato del día! 20% OFF (Pass 2 optical polish)
    defs.push(
      `<radialGradient id="warmGlow" cx="48%" cy="56%" r="48%">`,
      `  <stop offset="0%" stop-color="#9A3B1B" stop-opacity="0.65" />`,
      `  <stop offset="100%" stop-color="${palette.background}" stop-opacity="0" />`,
      `</radialGradient>`
    );
    bodyParts.push(
      `<rect width="${W}" height="${H}" fill="${palette.background}" />`,
      `<rect width="${W}" height="${H}" fill="url(#warmGlow)" />`
    );
    // Warm organic wave sweeping smoothly across lower-right & bottom
    bodyParts.push(
      `<path d="M 0 ${Math.round(H * 0.81)} C ${Math.round(W * 0.28)} ${Math.round(H * 0.72)}, ${Math.round(W * 0.64)} ${Math.round(H * 0.94)}, ${W} ${Math.round(H * 0.56)} L ${W} ${H} L 0 ${H} Z" fill="${palette.surface}" />`
    );
    layers.push({ layer_id: "bg", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });
    layers.push({ layer_id: "organic_wave", role: "shape", x: 0, y: Math.round(H * 0.56), width: W, height: Math.round(H * 0.44), z_index: 1 });

    // Eyebrow angled top-left
    if (input.eyebrow) {
      bodyParts.push(
        `<text x="86" y="108" transform="rotate(-11 86 108)" font-family="Noto Sans, sans-serif" font-size="34" font-weight="800" letter-spacing="5" fill="${palette.secondary_accent}">${escapeXml(input.eyebrow.toUpperCase())}</text>`
      );
    }

    // Expressive display serif italic headline
    const hSize = autoFitFontSize(headline, W - 120, 114, 64, 0.49);
    bodyParts.push(
      `<text x="${W / 2}" y="222" text-anchor="middle" font-family="Noto Serif Display, Noto Serif, Georgia, serif" font-size="${hSize}" font-weight="800" font-style="italic" fill="${palette.ink}">${escapeXml(headline)}</text>`
    );
    if (input.subheadline) {
      bodyParts.push(
        `<text x="${W / 2}" y="290" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="30" font-weight="700" letter-spacing="5.5" fill="${palette.ink}" opacity="0.94">${escapeXml(input.subheadline.toUpperCase())}</text>`
      );
    }
    layers.push({ layer_id: "headline", role: "typography", x: 60, y: 118, width: W - 120, height: 185, z_index: 2, editable_field: "headline" });

    // Circular overhead hero dish with grounded shadow + hand-drawn sun rays left
    const cx = Math.round(W * 0.46);
    const cy = Math.round(H * 0.59);
    const radius = Math.round(Math.min(W, H) * 0.285);
    defs.push(`<clipPath id="dishClip"><circle cx="${cx}" cy="${cy}" r="${radius}" /></clipPath>`);
    // Hand-drawn burst rays on upper-left of plate
    bodyParts.push(
      `<g stroke="${palette.ink}" stroke-width="14" stroke-linecap="round" opacity="0.94">`,
      `  <line x1="${cx - radius - 86}" y1="${cy - 98}" x2="${cx - radius - 22}" y2="${cy - 64}" />`,
      `  <line x1="${cx - radius - 46}" y1="${cy - 196}" x2="${cx - radius - 10}" y2="${cy - 124}" />`,
      `  <line x1="${cx - radius - 98}" y1="${cy + 4}" x2="${cx - radius - 30}" y2="${cy - 2}" />`,
      `</g>`
    );
    bodyParts.push(`<circle cx="${cx}" cy="${cy + 18}" r="${radius}" fill="#000000" opacity="0.38" filter="url(#softShadow)" />`);
    if (heroUri) {
      bodyParts.push(
        `<image href="${heroUri}" x="${cx - radius - 18}" y="${cy - radius - 18}" width="${(radius + 18) * 2}" height="${(radius + 18) * 2}" clip-path="url(#dishClip)" preserveAspectRatio="xMidYMid slice" />`
      );
    } else {
      bodyParts.push(`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="#1F1A17" stroke="${palette.ink}" stroke-width="4" />`);
    }
    layers.push({ layer_id: "hero_dish", role: "photo", x: cx - radius, y: cy - radius, width: radius * 2, height: radius * 2, z_index: 3, editable_field: "heroImageUri" });

    // Smooth organic sweeping curved arrow pointing from dish upper-right -> badge top
    const badgeCx = Math.round(W * 0.80);
    const badgeCy = Math.round(H * 0.76);
    const arrowStartX = cx + radius - 6;
    const arrowStartY = cy - 72;
    bodyParts.push(
      `<path d="M ${arrowStartX} ${arrowStartY} C ${arrowStartX + 110} ${arrowStartY - 24}, ${badgeCx + 56} ${badgeCy - 210}, ${badgeCx + 12} ${badgeCy - 134}" fill="none" stroke="${palette.secondary_accent}" stroke-width="11" stroke-linecap="round" />`,
      `<path d="M ${badgeCx - 16} ${badgeCy - 156} L ${badgeCx + 12} ${badgeCy - 130} L ${badgeCx + 38} ${badgeCy - 156}" fill="none" stroke="${palette.secondary_accent}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" />`
    );
    layers.push({ layer_id: "hand_arrow", role: "arrow", x: arrowStartX, y: arrowStartY - 30, width: 170, height: 200, z_index: 4 });

    // Bold stacked circular offer badge (20% giant over OFF)
    const offerLabel = (input.priceText ?? input.badgeText ?? "20% OFF").trim().toUpperCase();
    const offerTokens = offerLabel.split(/\s+/).filter(Boolean);
    const isTwoPartOffer = offerTokens.length === 2;
    bodyParts.push(
      `<g transform="rotate(-6 ${badgeCx} ${badgeCy})" filter="url(#hardBadgeShadow)">`,
      `  <circle cx="${badgeCx}" cy="${badgeCy}" r="118" fill="${palette.accent}" stroke="${palette.ink}" stroke-width="5" />`,
      ...(isTwoPartOffer
        ? [
            `  <text x="${badgeCx}" y="${badgeCy + 10}" text-anchor="middle" font-family="Open Sans Condensed, Noto Sans Black, sans-serif" font-size="${autoFitFontSize(offerTokens[0] ?? "", 186, 92, 48, 0.54)}" font-weight="900" fill="#FFFFFF">${escapeXml(offerTokens[0] ?? "")}</text>`,
            `  <text x="${badgeCx}" y="${badgeCy + 64}" text-anchor="middle" font-family="Open Sans Condensed, Noto Sans Black, sans-serif" font-size="${autoFitFontSize(offerTokens[1] ?? "", 165, 52, 32, 0.56)}" font-weight="900" letter-spacing="4" fill="${palette.ink}">${escapeXml(offerTokens[1] ?? "")}</text>`,
          ]
        : [
            `  <text x="${badgeCx}" y="${badgeCy + 22}" text-anchor="middle" font-family="Open Sans Condensed, Noto Sans Black, sans-serif" font-size="${autoFitFontSize(offerLabel, 190, 68, 36, 0.54)}" font-weight="900" fill="#FFFFFF">${escapeXml(offerLabel)}</text>`,
          ]),
      `</g>`
    );
    layers.push({ layer_id: "offer_badge", role: "badge", x: badgeCx - 118, y: badgeCy - 118, width: 236, height: 236, z_index: 5, editable_field: "priceText" });

    // Bottom CTA footer
    const footerText = input.ctaText ?? input.contactLine ?? "¡HACEMOS TU PEDIDO!";
    bodyParts.push(
      `<text x="${W / 2}" y="${H - 52}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="31" font-weight="800" letter-spacing="3.5" fill="#FFFFFF">${escapeXml(footerText.toUpperCase())}</text>`
    );
  } else if (input.archetype === "ranking_best_sellers") {
    // Ref C: Weekly Best-Sellers (Pass 2: zero circular grey disc, lush +18% product scale, refined boutique pills)
    bodyParts.push(`<rect width="${W}" height="${H}" fill="${palette.background}" />`);
    for (let sx = 0; sx < W; sx += 96) {
      bodyParts.push(`<rect x="${sx}" y="0" width="48" height="${H}" fill="#EFF6FF" opacity="0.72" />`);
    }
    const pad = 48;
    bodyParts.push(
      `<rect x="${pad}" y="${pad}" width="${W - pad * 2}" height="${H - pad * 2}" rx="14" fill="${palette.surface}" filter="url(#softShadow)" />`
    );
    layers.push({ layer_id: "striped_frame", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });
    layers.push({ layer_id: "paper_card", role: "shape", x: pad, y: pad, width: W - pad * 2, height: H - pad * 2, z_index: 1 });

    // Asymmetric editorial serif italic header + right social proof pill (clean breathing gap)
    const hLines = splitIntoBalancedLines(headline.toUpperCase(), 2, 13);
    const hSize = autoFitFontSize(hLines[0] ?? headline, 550, 78, 50, 0.54);
    hLines.forEach((line, idx) => {
      bodyParts.push(
        `<text x="${pad + 48}" y="${pad + 114 + idx * Math.round(hSize * 0.96)}" font-family="Noto Serif Display, Noto Serif, Georgia, serif" font-size="${hSize}" font-weight="800" font-style="italic" letter-spacing="-1" fill="${palette.ink}">${escapeXml(line)}</text>`
      );
    });
    if (input.badgeText) {
      const pillX = W - pad - 274;
      const pillY = pad + 62;
      bodyParts.push(
        `<text x="${pillX + 116}" y="${pillY - 12}" text-anchor="middle" font-family="Noto Serif, Georgia, serif" font-size="26" font-style="italic" fill="${palette.ink}">${escapeXml(input.eyebrow ?? "Destacado")}</text>`,
        `<rect x="${pillX}" y="${pillY}" width="232" height="60" rx="30" fill="${palette.accent}" />`,
        `<text x="${pillX + 116}" y="${pillY + 41}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="30" font-weight="800" fill="${palette.ink}">${escapeXml(input.badgeText)}</text>`
      );
      layers.push({ layer_id: "proof_pill", role: "badge", x: pillX, y: pillY, width: 232, height: 60, z_index: 2, editable_field: "badgeText" });
    }

    // 3 lush zig-zag rows (seamless paper blend, no grey halo disc!)
    const items = (input.rankingItems ?? []).slice(0, 3);
    const rowStart = pad + 245;
    const rowStep = Math.round((H - pad * 2 - 295) / Math.max(1, items.length || 3));
    items.forEach((item, idx) => {
      const imgOnLeft = idx % 2 === 0;
      const cy = rowStart + idx * rowStep + Math.round(rowStep * 0.46);
      const imgCx = imgOnLeft ? pad + 245 : W - pad - 245;
      const textX = imgOnLeft ? pad + 455 : pad + 64;
      const imgR = 162;

      const itemUri = resolveImageDataUri(item.imageUri) ?? heroUri;
      if (itemUri) {
        bodyParts.push(
          `<image href="${itemUri}" x="${imgCx - imgR}" y="${cy - imgR}" width="${imgR * 2}" height="${imgR * 2}" preserveAspectRatio="xMidYMid meet" />`
        );
      } else {
        bodyParts.push(`<circle cx="${imgCx}" cy="${cy}" r="${imgR - 12}" fill="${palette.secondary_accent}" />`);
      }

      // Rank circle badge perched on upper shoulder
      const numCx = imgOnLeft ? imgCx - imgR + 28 : imgCx + imgR - 28;
      const numCy = cy - imgR + 38;
      bodyParts.push(
        `<circle cx="${numCx}" cy="${numCy}" r="34" fill="${palette.accent}" stroke="#FFFFFF" stroke-width="5" />`,
        `<text x="${numCx}" y="${numCy + 12}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="34" font-weight="900" fill="#FFFFFF">${item.rank}</text>`
      );

      // Refined warm boutique price pill biting lower inner edge of product
      const px = imgOnLeft ? imgCx + 82 : imgCx - 82;
      const py = cy + imgR - 36;
      bodyParts.push(
        `<g filter="url(#softShadow)">`,
        `  <rect x="${px - 74}" y="${py - 32}" width="148" height="64" rx="32" fill="${palette.secondary_accent}" stroke="#D6C7AE" stroke-width="2" />`,
        `  <text x="${px}" y="${py + 12}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="35" font-weight="900" fill="${palette.ink}">${escapeXml(item.priceText)}</text>`,
        `</g>`
      );

      // Item typography block
      bodyParts.push(
        `<text x="${textX}" y="${cy - 20}" font-family="Noto Sans, sans-serif" font-size="36" font-weight="900" fill="#9A3412">${escapeXml(item.title.toUpperCase())}</text>`,
        `<text x="${textX}" y="${cy + 26}" font-family="Noto Sans, sans-serif" font-size="26" font-weight="500" fill="#44403C">${escapeXml(item.description.slice(0, 36))}</text>`
      );
      if (item.description.length > 36) {
        bodyParts.push(
          `<text x="${textX}" y="${cy + 62}" font-family="Noto Sans, sans-serif" font-size="26" font-weight="500" fill="#44403C">${escapeXml(item.description.slice(36, 72))}</text>`
        );
      }

      layers.push({
        layer_id: `ranking_row_${idx + 1}`,
        role: "photo",
        x: imgCx - imgR,
        y: cy - imgR,
        width: imgR * 2,
        height: imgR * 2,
        z_index: 3 + idx,
        editable_field: `rankingItems[${idx}]`,
      });
    });

    if (input.contactLine || input.socialHandle) {
      bodyParts.push(
        `<text x="${W / 2}" y="${H - pad - 24}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="24" font-weight="700" letter-spacing="3.5" fill="#57534E">${escapeXml([input.contactLine, input.socialHandle].filter(Boolean).join("  •  "))}</text>`
      );
    }
  } else if (input.archetype === "organic_promo_frame") {
    // Ref D: Promo Sábado $900 Hamburguesa (Pass 2: zero stray shadow ellipse, bigger higher hero burger, crisp trig curved arc)
    bodyParts.push(`<rect width="${W}" height="${H}" fill="${palette.background}" />`);
    // Organic espresso-brown central blob
    bodyParts.push(
      `<path d="M ${Math.round(W * 0.24)} 0 C ${Math.round(W * 0.16)} ${Math.round(H * 0.15)}, 0 ${Math.round(H * 0.23)}, 0 ${Math.round(H * 0.43)} L 0 ${Math.round(H * 0.78)} C ${Math.round(W * 0.20)} ${Math.round(H * 0.85)}, ${Math.round(W * 0.80)} ${Math.round(H * 0.85)}, ${W} ${Math.round(H * 0.72)} L ${W} ${Math.round(H * 0.34)} C ${Math.round(W * 0.90)} ${Math.round(H * 0.18)}, ${Math.round(W * 0.74)} ${Math.round(H * 0.11)}, ${Math.round(W * 0.66)} 0 Z" fill="${palette.surface}" />`
    );
    // Swiss dot-grids in opposite yellow corners
    const drawDotGrid = (ox: number, oy: number) => {
      const dots: string[] = [];
      for (let r = 0; r < 5; r += 1) {
        for (let c = 0; c < 4; c += 1) {
          dots.push(`<circle cx="${ox + c * 24}" cy="${oy + r * 24}" r="5.5" fill="${palette.surface}" opacity="0.88" />`);
        }
      }
      return dots.join("\n");
    };
    bodyParts.push(drawDotGrid(42, 42), drawDotGrid(W - 134, H - 154));
    layers.push({ layer_id: "bg_yellow", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });
    layers.push({ layer_id: "espresso_blob", role: "shape", x: 0, y: 0, width: W, height: Math.round(H * 0.85), z_index: 1 });

    // Eyebrow with flanking rules (generous clearance above accented uppercase glyphs like Á)
    if (input.eyebrow) {
      bodyParts.push(
        `<line x1="${W / 2 - 210}" y1="92" x2="${W / 2 - 132}" y2="92" stroke="${palette.ink}" stroke-width="5" stroke-linecap="round" />`,
        `<text x="${W / 2}" y="106" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="36" font-weight="800" letter-spacing="6" fill="${palette.ink}">${escapeXml(input.eyebrow.toUpperCase())}</text>`,
        `<line x1="${W / 2 + 132}" y1="92" x2="${W / 2 + 210}" y2="92" stroke="${palette.ink}" stroke-width="5" stroke-linecap="round" />`
      );
    }

    // Punchy yellow display headline
    const hSize = autoFitFontSize(headline.toUpperCase(), W - 180, 128, 72, 0.55);
    bodyParts.push(
      `<text x="${W / 2}" y="256" text-anchor="middle" font-family="Open Sans Condensed, Noto Sans Black, sans-serif" font-size="${hSize}" font-weight="900" font-style="italic" fill="${palette.accent}">${escapeXml(headline.toUpperCase())}</text>`
    );

    // 2-column subheadline | price divider
    if (input.subheadline || input.priceText) {
      const rowY = 342;
      bodyParts.push(`<line x1="${W / 2}" y1="${rowY - 46}" x2="${W / 2}" y2="${rowY + 34}" stroke="${palette.ink}" stroke-width="3.5" opacity="0.72" />`);
      if (input.subheadline) {
        bodyParts.push(
          `<text x="${W / 2 - 34}" y="${rowY}" text-anchor="end" font-family="Open Sans Condensed, Noto Sans, sans-serif" font-size="50" font-weight="900" fill="${palette.accent}">${escapeXml(input.subheadline.toUpperCase())}</text>`,
          `<text x="${W / 2 - 34}" y="${rowY + 32}" text-anchor="end" font-family="Noto Sans, sans-serif" font-size="22" font-weight="700" letter-spacing="3" fill="${palette.ink}">${escapeXml((input.priceSubtext ?? "DOBLE").toUpperCase())}</text>`
        );
      }
      if (input.priceText) {
        bodyParts.push(
          `<text x="${W / 2 + 34}" y="${rowY}" text-anchor="start" font-family="Open Sans Condensed, Noto Sans Black, sans-serif" font-size="58" font-weight="900" fill="${palette.accent}">${escapeXml(input.priceText)}</text>`,
          `<text x="${W / 2 + 34}" y="${rowY + 32}" text-anchor="start" font-family="Noto Sans, sans-serif" font-size="22" font-weight="700" letter-spacing="3" fill="${palette.ink}">${escapeXml((input.badgeText ?? "CON PAPAS").toUpperCase())}</text>`
        );
      }
    }

    // Hero product centered, bigger & elevated smoothly inside the espresso blob
    const prodSize = Math.round(Math.min(W * 0.78, H * 0.52));
    const prodX = Math.round((W - prodSize) / 2);
    const prodY = Math.round(H * 0.34);
    if (heroUri) {
      bodyParts.push(
        `<image href="${heroUri}" x="${prodX}" y="${prodY}" width="${prodSize}" height="${prodSize}" preserveAspectRatio="xMidYMid meet" />`
      );
    }
    layers.push({ layer_id: "hero_product", role: "photo", x: prodX, y: prodY, width: prodSize, height: prodSize, z_index: 3, editable_field: "heroImageUri" });

    // Crisp curved invitation arc directly embracing the top of the hero burger
    if (input.ctaText) {
      bodyParts.push(
        renderCurvedArcText(
          input.ctaText,
          W / 2,
          prodY + Math.round(prodSize * 0.49),
          Math.round(prodSize * 0.45),
          -44,
          44,
          25,
          palette.ink
        )
      );
    }

    // Clean yellow bottom footer with crisp address + dark espresso phone pill (ZERO stray shadows!)
    if (input.addressLine) {
      bodyParts.push(
        `<text x="${W / 2}" y="${H - 186}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="26" font-weight="800" letter-spacing="2.5" fill="${palette.surface}">${escapeXml(input.addressLine.toUpperCase())}</text>`
      );
    }
    if (input.contactLine) {
      bodyParts.push(
        `<rect x="${W / 2 - 270}" y="${H - 156}" width="540" height="78" rx="39" fill="${palette.surface}" filter="url(#softShadow)" />`,
        `<circle cx="${W / 2 - 224}" cy="${H - 117}" r="24" fill="${palette.background}" />`,
        `<text x="${W / 2 - 224}" y="${H - 107}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="26" font-weight="900" fill="${palette.surface}">☎</text>`,
        `<text x="${W / 2 + 18}" y="${H - 104}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${escapeXml(input.contactLine)}</text>`
      );
      layers.push({ layer_id: "phone_pill", role: "cta", x: W / 2 - 270, y: H - 156, width: 540, height: 78, z_index: 4, editable_field: "contactLine" });
    }
    if (input.socialHandle) {
      bodyParts.push(
        `<text x="${W / 2}" y="${H - 36}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="24" font-weight="800" letter-spacing="3.5" fill="${palette.surface}">${escapeXml(input.socialHandle.toUpperCase())}</text>`
      );
    }
  } else if (input.archetype === "retail_high_contrast") {
    // Ref F: Retail Alto Contraste (Yellow/Red punchy offer)
    bodyParts.push(`<rect width="${W}" height="${H}" fill="${palette.background}" />`);
    if (input.brandName) {
      bodyParts.push(
        `<text x="${W / 2}" y="96" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="32" font-weight="900" letter-spacing="5" fill="${palette.ink}">${escapeXml(input.brandName.toUpperCase())}</text>`
      );
    }
    const hLines = splitIntoBalancedLines(headline.toUpperCase(), 2, 12);
    const hSize = autoFitFontSize(hLines[0] ?? headline, W - 100, 134, 76, 0.52);
    hLines.forEach((line, idx) => {
      bodyParts.push(
        `<text x="${W / 2}" y="${240 + idx * Math.round(hSize * 0.92)}" text-anchor="middle" font-family="Open Sans Condensed, Noto Sans Black, sans-serif" font-size="${hSize}" font-weight="900" fill="#FFFFFF" stroke="${palette.ink}" stroke-width="6" paint-order="stroke" filter="url(#softShadow)">${escapeXml(line)}</text>`
      );
    });
    if (heroUri) {
      bodyParts.push(
        `<image href="${heroUri}" x="80" y="${Math.round(H * 0.36)}" width="${W - 160}" height="${Math.round(H * 0.44)}" preserveAspectRatio="xMidYMid meet" />`
      );
    }
    if (input.priceText) {
      bodyParts.push(
        `<g filter="url(#hardBadgeShadow)">`,
        `  <circle cx="220" cy="${Math.round(H * 0.72)}" r="126" fill="${palette.accent}" />`,
        `  <text x="220" y="${Math.round(H * 0.72) + 22}" text-anchor="middle" font-family="Open Sans Condensed, Noto Sans Black, sans-serif" font-size="68" font-weight="900" fill="#FFFFFF">${escapeXml(input.priceText)}</text>`,
        `</g>`
      );
    }
    bodyParts.push(
      `<rect x="72" y="${H - 144}" width="${W - 144}" height="88" rx="44" fill="#FFFFFF" />`,
      `<text x="${W / 2}" y="${H - 86}" text-anchor="middle" font-family="Noto Sans, sans-serif" font-size="38" font-weight="900" fill="${palette.accent}">${escapeXml(input.contactLine ?? input.ctaText ?? "HAZ TU PEDIDO HOY")}</text>`
    );
    layers.push({ layer_id: "retail_canvas", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });
  } else if (input.archetype === "iconic_minimal_metaphor") {
    // Ref G (Cannes Lions / Coca-Cola Cast-Shadow & Negative-Space Minimalism): 78%+ pure brand color field + 1 hero + <=5 words
    defs.push(
      `<radialGradient id="iconicGlow" cx="50%" cy="62%" r="62%">`,
      `  <stop offset="0%" stop-color="${palette.background}" />`,
      `  <stop offset="100%" stop-color="${palette.surface}" />`,
      `</radialGradient>`
    );
    bodyParts.push(`<rect width="${W}" height="${H}" fill="url(#iconicGlow)" />`);
    layers.push({ layer_id: "brand_field", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });

    if (input.brandName) {
      bodyParts.push(
        `<text x="${Math.round(W * 0.075)}" y="${Math.round(H * 0.085)}" font-family="Playfair Display, Georgia, serif" font-size="40" font-weight="700" font-style="italic" fill="${palette.ink}" opacity="0.95">${escapeXml(input.brandName)}</text>`
      );
      layers.push({ layer_id: "brand_mark", role: "typography", x: Math.round(W * 0.075), y: Math.round(H * 0.045), width: 320, height: 56, z_index: 1, editable_field: "brandName" });
    }

    // Center hero product with grounded contact shadow (leaves generous minimalist breathing room)
    const prodW = Math.round(W * 0.56);
    const prodH = Math.round(H * 0.58);
    const prodX = Math.round((W - prodW) / 2);
    const prodY = Math.round(H * 0.24);
    bodyParts.push(
      `<ellipse cx="${W / 2}" cy="${prodY + prodH - 22}" rx="${Math.round(prodW * 0.34)}" ry="22" fill="#000000" opacity="0.34" filter="url(#softShadow)" />`
    );
    if (heroUri) {
      bodyParts.push(
        `<image href="${heroUri}" x="${prodX}" y="${prodY}" width="${prodW}" height="${prodH}" preserveAspectRatio="xMidYMid meet" />`
      );
    }
    layers.push({ layer_id: "hero_metaphor", role: "photo", x: prodX, y: prodY, width: prodW, height: prodH, z_index: 2, editable_field: "heroImageUri" });

    // Ultra-restrained 2–5 word iconic display headline
    const hLines = splitIntoBalancedLines(headline, 2, 16);
    const hSize = autoFitFontSize(hLines[0] ?? headline, W - 160, 74, 42, 0.52);
    const textBaseY = Math.round(H * 0.87);
    hLines.forEach((line, idx) => {
      bodyParts.push(
        `<text x="${W / 2}" y="${textBaseY + idx * Math.round(hSize * 1.04)}" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-size="${hSize}" font-weight="700" letter-spacing="0.5" fill="${palette.ink}">${escapeXml(line)}</text>`
      );
    });
    layers.push({ layer_id: "iconic_copy", role: "typography", x: 80, y: textBaseY - hSize, width: W - 160, height: hLines.length * hSize, z_index: 3, editable_field: "headline" });
  } else if (input.archetype === "cgi_splash_hero") {
    // Ref H (Macro Liquid Splash & Condensation Studio — Coca-Cola / Pepsi global shoot)
    defs.push(
      `<radialGradient id="splashStudio" cx="50%" cy="46%" r="58%">`,
      `  <stop offset="0%" stop-color="${palette.background}" />`,
      `  <stop offset="100%" stop-color="${palette.surface}" />`,
      `</radialGradient>`,
      `<radialGradient id="rimHalo" cx="50%" cy="48%" r="36%">`,
      `  <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.22" />`,
      `  <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0" />`,
      `</radialGradient>`
    );
    bodyParts.push(
      `<rect width="${W}" height="${H}" fill="url(#splashStudio)" />`,
      `<rect width="${W}" height="${H}" fill="url(#rimHalo)" />`
    );
    layers.push({ layer_id: "splash_backdrop", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });

    // Dynamic tilted hero product + grounded floor shadow
    const pSize = Math.round(Math.min(W * 0.72, H * 0.58));
    const px = Math.round((W - pSize) / 2);
    const py = Math.round(H * 0.14);
    bodyParts.push(
      `<ellipse cx="${W / 2}" cy="${py + pSize + 18}" rx="${Math.round(pSize * 0.32)}" ry="24" fill="#000000" opacity="0.48" filter="url(#softShadow)" />`
    );
    if (heroUri) {
      bodyParts.push(
        `<g transform="rotate(-8 ${W / 2} ${py + pSize / 2})">`,
        `  <image href="${heroUri}" x="${px}" y="${py}" width="${pSize}" height="${pSize}" preserveAspectRatio="xMidYMid meet" />`,
        `</g>`
      );
    }
    layers.push({ layer_id: "splash_product", role: "photo", x: px, y: py, width: pSize, height: pSize, z_index: 1, editable_field: "heroImageUri" });

    // Clean stacked bold studio headline + brand lockup at bottom 22%
    const hLines = splitIntoBalancedLines(headline.toUpperCase(), 2, 16);
    const hSize = autoFitFontSize(hLines[0] ?? headline, W - 140, 82, 46, 0.54);
    const baseY = Math.round(H * 0.80);
    hLines.forEach((line, idx) => {
      bodyParts.push(
        `<text x="${W / 2}" y="${baseY + idx * Math.round(hSize * 0.90)}" text-anchor="middle" font-family="Archivo Black, Poppins, Noto Sans Black, sans-serif" font-size="${hSize}" font-weight="900" letter-spacing="-1" fill="${palette.ink}" filter="url(#softShadow)">${escapeXml(line)}</text>`
      );
    });
    if (input.subheadline || input.brandName) {
      bodyParts.push(
        `<text x="${W / 2}" y="${H - 54}" text-anchor="middle" font-family="Poppins, Montserrat, sans-serif" font-size="26" font-weight="600" letter-spacing="4" fill="${palette.secondary_accent}">${escapeXml((input.subheadline ?? input.brandName ?? "").toUpperCase())}</text>`
      );
    }
    layers.push({ layer_id: "splash_headline", role: "typography", x: 70, y: baseY - hSize, width: W - 140, height: hLines.length * hSize, z_index: 2, editable_field: "headline" });
  } else if (input.archetype === "split_portrait_brand_block") {
    // Ref I (50/50 Split Editorial Portrait + Solid Brand Monolith — "Best Coke Ever?")
    const splitX = Math.round(W * 0.50);
    bodyParts.push(
      `<rect x="0" y="0" width="${splitX}" height="${H}" fill="${palette.background}" />`,
      `<rect x="${splitX}" y="0" width="${W - splitX}" height="${H}" fill="${palette.surface}" />`
    );
    layers.push({ layer_id: "split_bg_photo_slot", role: "background", x: 0, y: 0, width: splitX, height: H, z_index: 0 });
    layers.push({ layer_id: "split_brand_block", role: "shape", x: splitX, y: 0, width: W - splitX, height: H, z_index: 1 });

    if (heroUri) {
      defs.push(`<clipPath id="leftHalfClip"><rect x="0" y="0" width="${splitX}" height="${H}" /></clipPath>`);
      bodyParts.push(
        `<image href="${heroUri}" x="0" y="0" width="${splitX}" height="${H}" clip-path="url(#leftHalfClip)" preserveAspectRatio="xMidYMid slice" />`
      );
      layers.push({ layer_id: "editorial_portrait", role: "photo", x: 0, y: 0, width: splitX, height: H, z_index: 2, editable_field: "heroImageUri" });
    }

    // Stacked left-aligned giant bimodal contrast headline on solid right brand panel (zero text over face!)
    const hLines = splitIntoBalancedLines(headline, 3, 10);
    const maxLine = hLines.reduce((a, b) => (a.length >= b.length ? a : b), "");
    const blockPad = Math.round((W - splitX) * 0.12);
    const hSize = autoFitFontSize(maxLine, W - splitX - blockPad * 2, 112, 54, 0.54);
    const totalH = hLines.length * Math.round(hSize * 0.94);
    const startY = Math.round((H - totalH) / 2 + hSize * 0.78);
    hLines.forEach((line, idx) => {
      const lineFill = idx === 1 ? palette.ink : palette.accent;
      bodyParts.push(
        `<text x="${splitX + blockPad}" y="${startY + idx * Math.round(hSize * 0.94)}" font-family="Poppins, Archivo Black, sans-serif" font-size="${hSize}" font-weight="900" letter-spacing="-2" fill="${lineFill}">${escapeXml(line)}</text>`
      );
    });
    layers.push({ layer_id: "split_headline", role: "typography", x: splitX + blockPad, y: startY - hSize, width: W - splitX - blockPad * 2, height: totalH, z_index: 3, editable_field: "headline" });

    if (input.ctaText || input.subheadline) {
      bodyParts.push(
        `<text x="${W - blockPad}" y="${H - 54}" text-anchor="end" font-family="Poppins, sans-serif" font-size="24" font-weight="700" letter-spacing="1" fill="${palette.ink}">${escapeXml(input.ctaText ?? input.subheadline ?? "")}</text>`
      );
      layers.push({ layer_id: "split_micro_cta", role: "cta", x: splitX + blockPad, y: H - 84, width: W - splitX - blockPad * 2, height: 42, z_index: 4, editable_field: "ctaText" });
    }
  } else if (input.archetype === "depth_watermark_hero") {
    // Ref J (3-Plane Shallow-DoF Foreground Product + Giant Blurred Background Brand Wordmark)
    defs.push(
      `<radialGradient id="depthField" cx="50%" cy="46%" r="65%">`,
      `  <stop offset="0%" stop-color="${palette.background}" />`,
      `  <stop offset="100%" stop-color="${palette.surface}" />`,
      `</radialGradient>`,
      `<filter id="opticalBokeh" x="-20%" y="-20%" width="140%" height="140%">`,
      `  <feGaussianBlur stdDeviation="14" />`,
      `</filter>`
    );
    bodyParts.push(`<rect width="${W}" height="${H}" fill="url(#depthField)" />`);
    layers.push({ layer_id: "depth_bg", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });

    // Plane 1: Oversized optical-blurred brand watermark bleeding off left & right edges
    const wmText = (input.brandName ?? headline).trim();
    bodyParts.push(
      `<text x="${W / 2}" y="${Math.round(H * 0.56)}" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-size="${Math.round(W * 0.34)}" font-weight="800" font-style="italic" fill="${palette.ink}" opacity="0.28" filter="url(#opticalBokeh)">${escapeXml(wmText)}</text>`
    );
    layers.push({ layer_id: "blurred_watermark", role: "typography", x: 0, y: Math.round(H * 0.25), width: W, height: Math.round(H * 0.42), z_index: 1, editable_field: "brandName" });

    // Plane 2: Razor-sharp foreground hero product / hand
    if (heroUri) {
      const pW = Math.round(W * 0.72);
      const pH = Math.round(H * 0.72);
      bodyParts.push(
        `<image href="${heroUri}" x="${Math.round((W - pW) / 2)}" y="${Math.round(H * 0.14)}" width="${pW}" height="${pH}" preserveAspectRatio="xMidYMid meet" filter="url(#softShadow)" />`
      );
      layers.push({ layer_id: "sharp_foreground_hero", role: "photo", x: Math.round((W - pW) / 2), y: Math.round(H * 0.14), width: pW, height: pH, z_index: 2, editable_field: "heroImageUri" });
    }

    // Plane 3: Crisp top-left brand seal + wide-tracked editorial micro-tagline along bottom
    if (input.brandName) {
      bodyParts.push(
        `<text x="${Math.round(W * 0.08)}" y="${Math.round(H * 0.09)}" font-family="Playfair Display, Georgia, serif" font-size="44" font-weight="700" font-style="italic" fill="${palette.ink}">${escapeXml(input.brandName)}</text>`
      );
    }
    const microTag = (input.subheadline ?? headline).toUpperCase();
    bodyParts.push(
      `<text x="${W / 2}" y="${H - 58}" text-anchor="middle" font-family="Poppins, Montserrat, sans-serif" font-size="22" font-weight="600" letter-spacing="11" fill="${palette.ink}" opacity="0.92">${escapeXml(microTag)}</text>`
    );
    layers.push({ layer_id: "micro_tagline", role: "typography", x: 64, y: H - 86, width: W - 128, height: 38, z_index: 3, editable_field: "headline" });
  } else if (input.archetype === "vintage_midcentury") {
    // 11. Cartel Vintage Mid-Century (San Bosco exact 3-ink poster system: hero illustration top + compact Anton monolith + vertical -90° label)
    bodyParts.push(`<rect width="${W}" height="${H}" fill="${palette.background}" />`);
    layers.push({ layer_id: "vintage_bg", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });

    const sideMargin = Math.round(W * 0.12);
    const monoTop = Math.round(H * 0.50);
    const monoBottom = Math.round(H * 0.925);

    // Bottom typographic monolith rendered first so foreground illustration/shoe can overlap slightly
    const hLines = splitIntoBalancedLines(headline.toUpperCase(), 2, 10);
    const topWord = hLines[0] ?? headline.toUpperCase();
    const botWord = hLines[1] ?? (input.subheadline ?? "").toUpperCase();
    const leftTextX = sideMargin + 86;
    const rightColW = W - sideMargin - leftTextX;

    if (input.eyebrow) {
      bodyParts.push(
        `<g transform="translate(${sideMargin + 56}, ${monoBottom}) rotate(-90) scale(1.04, 1.0)">`,
        `  <text x="0" y="0" font-family="Anton, Oswald, sans-serif" font-size="64" font-weight="400" letter-spacing="1.5" fill="${palette.ink}">${escapeXml(input.eyebrow.toUpperCase())}</text>`,
        `</g>`
      );
    }

    const topScaleX = topWord.length > 6 ? 0.72 : 0.84;
    bodyParts.push(
      `<g transform="translate(${leftTextX}, ${Math.round(H * 0.708)}) scale(${topScaleX}, 1.03)">`,
      `  <text x="0" y="0" font-family="Anton, Oswald, sans-serif" font-size="310" font-weight="400" letter-spacing="-2" fill="${palette.ink}">${escapeXml(topWord)}</text>`,
      `</g>`
    );

    if (input.priceText || input.contactLine) {
      const stackText = (input.priceText ?? input.contactLine ?? "").trim();
      const stackLines = splitIntoBalancedLines(stackText, 3, 10);
      stackLines.forEach((ln, idx) => {
        bodyParts.push(
          `<text x="${Math.round(W * 0.652)}" y="${Math.round(H * 0.608) + idx * 66}" font-family="Anton, Barlow Condensed, sans-serif" font-size="60" font-weight="400" fill="${palette.ink}">${escapeXml(ln)}</text>`
        );
      });
    }

    if (botWord) {
      const botScaleX = botWord.length > 6 ? 0.74 : 0.82;
      bodyParts.push(
        `<g transform="translate(${leftTextX}, ${monoBottom}) scale(${botScaleX}, 1.04)">`,
        `  <text x="0" y="0" font-family="Anton, Oswald, sans-serif" font-size="316" font-weight="400" letter-spacing="-2" fill="${palette.ink}">${escapeXml(botWord)}</text>`,
        `</g>`
      );
    }
    layers.push({
      layer_id: "vintage_monolith",
      role: "typography",
      x: sideMargin,
      y: monoTop,
      width: rightColW + 86,
      height: monoBottom - monoTop,
      z_index: 1,
      editable_field: "headline",
    });

    if (heroUri) {
      bodyParts.push(
        `<image href="${heroUri}" x="${Math.round(W * 0.135)}" y="22" width="${Math.round(W * 0.73)}" height="${Math.round(H * 0.48)}" preserveAspectRatio="xMidYMid meet" />`
      );
      layers.push({
        layer_id: "vintage_subject_cutout",
        role: "photo",
        x: Math.round(W * 0.135),
        y: 22,
        width: Math.round(W * 0.73),
        height: Math.round(H * 0.48),
        z_index: 2,
        editable_field: "heroImageUri",
      });
    }
  } else if (input.archetype === "editorial_collage") {
    // 12. Collage Editorial Kraft / Scrapbook: kraft paper texture + torn white card + rotated photo frame + tape strips
    bodyParts.push(`<rect width="${W}" height="${H}" fill="${palette.background}" />`);
    layers.push({ layer_id: "kraft_bg", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });

    // Torn-edge cream paper block on top supporting headline
    const cardW = W - 128;
    const cardH = Math.round(H * 0.25);
    const tornPath = `M 64 78 L ${W - 64} 72 L ${W - 64} ${72 + cardH} Q ${Math.round(W * 0.75)} ${72 + cardH - 14}, ${Math.round(W * 0.50)} ${72 + cardH + 8} Q ${Math.round(W * 0.25)} ${72 + cardH - 10}, 64 ${72 + cardH} Z`;
    bodyParts.push(`<path d="${tornPath}" fill="${palette.surface}" filter="url(#softShadow)" />`);
    // Decorative paper tape strips
    bodyParts.push(
      `<rect x="110" y="54" width="128" height="34" transform="rotate(-12 174 71)" fill="${palette.secondary_accent}" opacity="0.68" />`,
      `<rect x="${W - 238}" y="58" width="128" height="34" transform="rotate(9 ${W - 174} 75)" fill="${palette.secondary_accent}" opacity="0.68" />`
    );

    const hLines = splitIntoBalancedLines(headline.toUpperCase(), 2, 14);
    const hSize = autoFitFontSize(hLines[0] ?? headline, cardW - 64, 96, 52, 0.52);
    hLines.forEach((ln, idx) => {
      bodyParts.push(
        `<text x="${W / 2}" y="${164 + idx * Math.round(hSize * 0.94)}" text-anchor="middle" font-family="Anton, Poppins, sans-serif" font-size="${hSize}" letter-spacing="-1" fill="${palette.ink}">${escapeXml(ln)}</text>`
      );
    });
    layers.push({ layer_id: "collage_headline_card", role: "typography", x: 64, y: 72, width: cardW, height: cardH, z_index: 2, editable_field: "headline" });

    // Rotated Polaroid / scrapbook photo cutout in center
    const frameW = Math.round(W * 0.76);
    const frameH = Math.round(H * 0.48);
    const fx = Math.round((W - frameW) / 2);
    const fy = Math.round(H * 0.36);
    bodyParts.push(`<g transform="rotate(-2.5 ${W / 2} ${fy + frameH / 2})" filter="url(#softShadow)">`);
    bodyParts.push(`  <rect x="${fx}" y="${fy}" width="${frameW}" height="${frameH}" rx="4" fill="#FFFFFF" />`);
    if (heroUri) {
      bodyParts.push(`  <image href="${heroUri}" x="${fx + 22}" y="${fy + 22}" width="${frameW - 44}" height="${frameH - 86}" preserveAspectRatio="xMidYMid slice" />`);
    } else {
      bodyParts.push(`  <rect x="${fx + 22}" y="${fy + 22}" width="${frameW - 44}" height="${frameH - 86}" fill="${palette.accent}" opacity="0.18" />`);
    }
    if (input.subheadline) {
      bodyParts.push(`  <text x="${W / 2}" y="${fy + frameH - 24}" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-style="italic" font-size="28" fill="${palette.ink}">${escapeXml(input.subheadline)}</text>`);
    }
    bodyParts.push(`</g>`);
    layers.push({ layer_id: "collage_photo_frame", role: "photo", x: fx, y: fy, width: frameW, height: frameH, z_index: 3, editable_field: "heroImageUri" });

    if (input.ctaText || input.priceText) {
      const ctaY = H - 118;
      bodyParts.push(
        `<rect x="${W / 2 - 220}" y="${ctaY}" width="440" height="64" rx="8" transform="rotate(1.5 ${W / 2} ${ctaY + 32})" fill="${palette.accent}" filter="url(#hardBadgeShadow)" />`,
        `<text x="${W / 2}" y="${ctaY + 42}" text-anchor="middle" transform="rotate(1.5 ${W / 2} ${ctaY + 32})" font-family="Poppins, sans-serif" font-weight="800" font-size="28" letter-spacing="1.5" fill="#FFFFFF">${escapeXml((input.ctaText ?? input.priceText ?? "").toUpperCase())}</text>`
      );
      layers.push({ layer_id: "collage_cta", role: "cta", x: W / 2 - 220, y: ctaY, width: 440, height: 64, z_index: 4, editable_field: "ctaText" });
    }
  } else if (input.archetype === "viral_hook_bold") {
    // 13. Miniatura Viral / Urgencia Neo-Bauhaus: 1-4 giant bold words + geometric Bauhaus blocks + high contrast
    bodyParts.push(`<rect width="${W}" height="${H}" fill="${palette.background}" />`);
    bodyParts.push(
      `<circle cx="${W - 70}" cy="70" r="190" fill="${palette.secondary_accent}" opacity="0.92" />`,
      `<circle cx="95" cy="${H - 65}" r="220" fill="${palette.accent}" opacity="0.95" />`
    );
    layers.push({ layer_id: "bauhaus_bg", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });

    if (heroUri) {
      const pH = Math.round(H * 0.56);
      bodyParts.push(
        `<image href="${heroUri}" x="72" y="${Math.round(H * 0.34)}" width="${W - 144}" height="${pH}" preserveAspectRatio="xMidYMid meet" filter="url(#softShadow)" />`
      );
      layers.push({ layer_id: "viral_subject", role: "photo", x: 72, y: Math.round(H * 0.34), width: W - 144, height: pH, z_index: 1, editable_field: "heroImageUri" });
    }

    const hLines = splitIntoBalancedLines(headline.toUpperCase(), 2, 10);
    const hSize = autoFitFontSize(hLines[0] ?? headline, W - 140, 148, 76, 0.54);
    hLines.forEach((ln, idx) => {
      bodyParts.push(
        `<text x="72" y="${178 + idx * Math.round(hSize * 0.90)}" font-family="Archivo Black, Anton, sans-serif" font-size="${hSize}" font-weight="900" letter-spacing="-3" fill="${palette.ink}" stroke="#000000" stroke-width="10" paint-order="stroke fill" filter="url(#softShadow)">${escapeXml(ln)}</text>`
      );
    });
    layers.push({ layer_id: "viral_hook_headline", role: "typography", x: 72, y: 72, width: W - 144, height: hLines.length * Math.round(hSize * 0.95), z_index: 2, editable_field: "headline" });

    if (input.badgeText || input.subheadline) {
      const pillY = H - 150;
      const badgeTxt = (input.badgeText ?? input.subheadline ?? "").toUpperCase();
      bodyParts.push(
        `<rect x="${W - 440}" y="${pillY}" width="376" height="72" rx="12" fill="${palette.surface}" filter="url(#hardBadgeShadow)" />`,
        `<text x="${W - 252}" y="${pillY + 47}" text-anchor="middle" font-family="Poppins, sans-serif" font-weight="900" font-size="30" letter-spacing="1.5" fill="#FFFFFF">${escapeXml(badgeTxt)}</text>`
      );
      layers.push({ layer_id: "viral_badge", role: "badge", x: W - 440, y: pillY, width: 376, height: 72, z_index: 3, editable_field: "badgeText" });
    }
  } else if (input.archetype === "mixed_media_doodle") {
    // 14. Mixed-Media Foto Real + Tinta 3D: sunlit photography + hand-drawn organic ink loops & circular brand stamp
    bodyParts.push(`<rect width="${W}" height="${H}" fill="${palette.background}" />`);
    layers.push({ layer_id: "mixed_bg", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });

    if (heroUri) {
      bodyParts.push(
        `<image href="${heroUri}" x="0" y="${Math.round(H * 0.24)}" width="${W}" height="${Math.round(H * 0.76)}" preserveAspectRatio="xMidYMid slice" />`
      );
      layers.push({ layer_id: "mixed_photo", role: "photo", x: 0, y: Math.round(H * 0.24), width: W, height: Math.round(H * 0.76), z_index: 1, editable_field: "heroImageUri" });
    }

    // Organic hand-drawn brush strokes wrapping dynamically around the product zone
    bodyParts.push(
      `<g fill="none" stroke="${palette.ink}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity="0.90">`,
      `  <path d="M 110 ${Math.round(H * 0.62)} C 60 ${Math.round(H * 0.50)}, 140 ${Math.round(H * 0.42)}, 220 ${Math.round(H * 0.44)}" />`,
      `  <path d="M ${W - 120} ${Math.round(H * 0.48)} C ${W - 40} ${Math.round(H * 0.58)}, ${W - 90} ${Math.round(H * 0.74)}, ${W - 190} ${Math.round(H * 0.72)}" />`,
      `  <path d="M 140 ${Math.round(H * 0.70)} L 175 ${Math.round(H * 0.72)} M 132 ${Math.round(H * 0.74)} L 172 ${Math.round(H * 0.74)}" />`,
      `</g>`
    );

    const hLines = splitIntoBalancedLines(headline.toUpperCase(), 2, 16);
    const hSize = autoFitFontSize(hLines[0] ?? headline, W - 160, 84, 48, 0.52);
    hLines.forEach((ln, idx) => {
      bodyParts.push(
        `<text x="72" y="${142 + idx * Math.round(hSize * 0.95)}" font-family="Poppins, Archivo Black, sans-serif" font-size="${hSize}" font-weight="900" letter-spacing="-1.5" fill="${palette.accent}">${escapeXml(ln)}</text>`
      );
    });
    layers.push({ layer_id: "mixed_headline", role: "typography", x: 72, y: 66, width: W - 160, height: hLines.length * Math.round(hSize * 0.96), z_index: 2, editable_field: "headline" });

    if (input.brandName) {
      const cx = W - 148;
      const cy = 132;
      bodyParts.push(
        `<circle cx="${cx}" cy="${cy}" r="74" fill="${palette.accent}" filter="url(#hardBadgeShadow)" />`,
        `<text x="${cx}" y="${cy + 10}" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-style="italic" font-weight="700" font-size="28" fill="#FFFFFF">${escapeXml(input.brandName.slice(0, 10))}</text>`
      );
      layers.push({ layer_id: "mixed_brand_seal", role: "badge", x: cx - 74, y: cy - 74, width: 148, height: 148, z_index: 3, editable_field: "brandName" });
    }
  } else {
    // Ref E: Editorial Prestigio (BARCELONA exact 1:1 Depth Overlap engine!)
    // Monumental Cinzel headline renders BEHIND transparent subject cutout with clean 3.3% left/right margins
    defs.push(
      `<radialGradient id="editorialVig" cx="50%" cy="45%" r="72%">`,
      `  <stop offset="0%" stop-color="${palette.surface}" />`,
      `  <stop offset="100%" stop-color="${palette.background}" />`,
      `</radialGradient>`
    );
    bodyParts.push(`<rect width="${W}" height="${H}" fill="url(#editorialVig)" />`);
    const sideMargin = Math.round(W * 0.033);
    const hSize = autoFitFontSize(headline.toUpperCase(), W - sideMargin * 2, 290, 88, 0.59);
    const hBaseY = Math.round(H * 0.31);
    bodyParts.push(
      `<g transform="translate(${W / 2}, ${hBaseY}) scale(0.955, 1.24)">`,
      `  <text x="0" y="0" text-anchor="middle" font-family="Cinzel, Playfair Display, Georgia, serif" font-size="${hSize}" font-weight="500" letter-spacing="-2" fill="${palette.ink}">${escapeXml(headline.toUpperCase())}</text>`,
      `</g>`
    );
    layers.push({ layer_id: "editorial_headline_behind", role: "typography", x: sideMargin, y: Math.round(H * 0.045), width: W - sideMargin * 2, height: hBaseY, z_index: 1, editable_field: "headline" });

    // Transparent architectural/product cutout renders IN FRONT OF headline for real 3D Depth Overlap!
    if (heroUri) {
      bodyParts.push(
        `<image href="${heroUri}" x="0" y="${Math.round(H * 0.13)}" width="${W}" height="${Math.round(H * 0.87)}" preserveAspectRatio="xMidYMin slice" />`
      );
      layers.push({ layer_id: "editorial_subject_depth_overlap", role: "photo", x: 0, y: Math.round(H * 0.13), width: W, height: Math.round(H * 0.87), z_index: 2, editable_field: "heroImageUri" });
    }
    if (input.subheadline) {
      const subLines = splitIntoBalancedLines(input.subheadline, 3, 24);
      subLines.forEach((line, idx) => {
        bodyParts.push(
          `<text x="${Math.round(W * 0.056)}" y="${Math.round(H * 0.455) + idx * 42}" font-family="Playfair Display, Georgia, serif" font-size="34" font-weight="400" fill="${palette.ink}">${escapeXml(line)}</text>`
        );
      });
    }
    if (input.brandName) {
      const pillW = Math.max(178, input.brandName.length * 14 + 54);
      bodyParts.push(
        `<rect x="38" y="${H - 96}" width="${pillW}" height="44" rx="22" fill="${palette.background}" fill-opacity="0.90" stroke="${palette.secondary_accent}" stroke-width="1.2" />`,
        `<text x="${38 + pillW / 2}" y="${H - 68}" text-anchor="middle" font-family="Montserrat, Poppins, sans-serif" font-size="16" font-weight="500" letter-spacing="1.4" fill="${palette.ink}">${escapeXml(input.brandName.toUpperCase())}</text>`
      );
    }
    layers.push({ layer_id: "editorial_canvas", role: "background", x: 0, y: 0, width: W, height: H, z_index: 0 });
  }

  const svgMarkup = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
    `  <defs>`,
    ...defs.map((d) => `    ${d}`),
    `  </defs>`,
    ...bodyParts.map((b) => `  ${b}`),
    `</svg>`,
  ].join("\n");

  const rsvgAvailable = checkRsvgAvailable();
  let writtenSvg: string | null = null;
  let writtenPng: string | null = null;
  let grainApplied = false;

  if (input.outputSvgPath?.trim()) {
    const absSvg = path.resolve(input.outputSvgPath.trim());
    fs.mkdirSync(path.dirname(absSvg), { recursive: true });
    fs.writeFileSync(absSvg, svgMarkup, "utf8");
    writtenSvg = absSvg;
  }

  if (input.outputPngPath?.trim() && rsvgAvailable) {
    const absPng = path.resolve(input.outputPngPath.trim());
    fs.mkdirSync(path.dirname(absPng), { recursive: true });
    const tmpSvg = writtenSvg ?? `${absPng}.tmp.svg`;
    if (!writtenSvg) {
      fs.writeFileSync(tmpSvg, svgMarkup, "utf8");
    }
    const fontEnv = ensureZokralFontconfig(process.env);
    const conv = spawnSync("rsvg-convert", ["-w", String(W), "-h", String(H), "-o", absPng, tmpSvg], {
      stdio: "pipe",
      timeout: 15000,
      env: fontEnv,
    });
    if (!writtenSvg && fs.existsSync(tmpSvg)) {
      fs.unlinkSync(tmpSvg);
    }
    if (conv.status === 0 && fs.existsSync(absPng)) {
      writtenPng = absPng;
      if (typeof input.grainStrength === "number" && input.grainStrength > 0) {
        grainApplied = applyMonochromeFilmGrain(absPng, input.grainStrength);
      }
    }
  }

  const spatialChecks = evaluateSpatialChecks(layers, W, H, format);

  return {
    status: wcagPassed ? "ready" : "invalid_contrast",
    reason: wcagPassed
      ? `Pieza '${input.archetype}' generada con protocolo multi-capa, contraste WCAG AA (${headlineContrast}:1) y cero texto derretido.`
      : `Contraste insuficiente (${headlineContrast}:1 < 4.5:1) entre tinta ${palette.ink} y fondo ${headlineSurface}.`,
    archetype: input.archetype,
    canvas: { width: W, height: H, format },
    palette,
    contrast_check: {
      headline_contrast: headlineContrast,
      wcag_aa_passed: wcagPassed,
    },
    spatial_checks: spatialChecks,
    layer_protocol: layers,
    clean_photo_prompt_7_components: buildCleanPhotoPrompt(input, format),
    svg_markup: svgMarkup,
    written_svg_path: writtenSvg,
    written_png_path: writtenPng,
    rsvg_convert_available: rsvgAvailable,
    grain_applied: grainApplied,
  };
}
