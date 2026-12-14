import { spawnSync } from "node:child_process";
import { buildAdLayoutSpec } from "./ad-layout-spec.js";
import {
  VERTICAL_SAFE_ZONE,
  ViralityPlanInput,
  buildHyperFramesProject,
} from "./hyperframes-spec.js";
import { CreativeBrief } from "../contracts/index.js";
import { calculateContrastRatio, normalizeHexColor } from "../branding/audit.js";

function escapeSvgText(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface BuildExecutableMediaPipelineInput {
  brief: CreativeBrief;
  actor: string;
  productName: string;
  whoBuys: string;
  priceMinor: number | null;
  currencyName: string;
  proofYouCanShow?: string | null;
  script: string;
  viralityPlan: ViralityPlanInput;
  assetIds: string[];
  paperHex?: string;
  inkHex?: string;
  accentHex?: string;
  inputVideoPath?: string;
  audioPath?: string;
  outputMp4Path?: string;
}

export interface ExecutableMediaPipelineResult {
  status: "ready" | "invalid_contrast";
  reason: string;
  ffmpeg_available_in_path: boolean;
  ad_overlay_svg_1080x1080: string;
  vertical_safe_zone_svg_1080x1920: string;
  hyperframes_project: ReturnType<typeof buildHyperFramesProject>;
  ffmpeg_render_args: string[];
  ffmpeg_command_preview: string;
}

function checkFfmpegInstalled(): boolean {
  try {
    const res = spawnSync("ffmpeg", ["-version"], {
      stdio: "ignore",
      timeout: 1500,
    });
    return res.status === 0;
  } catch {
    return false;
  }
}

/**
 * Generates executable vector ad/overlay SVG assets (1080x1080 and 1080x1920 9:16 safe zone)
 * plus a validated HyperFrames spec (WeakHookError + WCAG contrast + zero watermark) and an
 * exact ffmpeg execution command without fabricating render outputs (G02, G04).
 */
export function buildExecutableMediaPipeline(
  input: BuildExecutableMediaPipelineInput
): ExecutableMediaPipelineResult {
  const paper = normalizeHexColor(input.paperHex ?? "#FAF8F5") ?? "#FAF8F5";
  const ink = normalizeHexColor(input.inkHex ?? "#0F172A") ?? "#0F172A";
  const accent = normalizeHexColor(input.accentHex ?? "#0F766E") ?? "#0F766E";

  const adSpec = buildAdLayoutSpec({
    productName: input.productName,
    whoBuys: input.whoBuys,
    priceMinor: input.priceMinor,
    currencyName: input.currencyName,
    proofYouCanShow: input.proofYouCanShow ?? null,
  });

  const project = buildHyperFramesProject({
    brief: input.brief,
    actor: input.actor,
    script: input.script,
    captionPlacement: {
      x: VERTICAL_SAFE_ZONE.minX,
      y: 1180,
      width: VERTICAL_SAFE_ZONE.maxX - VERTICAL_SAFE_ZONE.minX,
      height: 220,
    },
    assetIds: input.assetIds,
    viralityPlan: input.viralityPlan,
    captionColors: { textHex: paper, backgroundHex: ink },
  });

  const contrast = calculateContrastRatio(ink, paper);
  const ffmpegAvailable = checkFfmpegInstalled();

  const overlayHeadline = escapeSvgText(adSpec.overlay.headline || input.productName);
  const priceText = adSpec.overlay.price_line ? escapeSvgText(adSpec.overlay.price_line) : "";
  const proofText = adSpec.overlay.proof_line ? escapeSvgText(adSpec.overlay.proof_line) : "";

  const svg1080 = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="1080" height="1080">`,
    `  <rect width="1080" height="1080" fill="${paper}" />`,
    `  <rect x="64" y="64" width="952" height="952" rx="24" fill="none" stroke="${accent}" stroke-width="4" />`,
    `  <text x="108" y="210" font-family="Source Sans 3, system-ui, sans-serif" font-size="60" font-weight="700" fill="${ink}">${overlayHeadline}</text>`,
    ...(priceText
      ? [
          `  <text x="108" y="340" font-family="Source Sans 3, system-ui, sans-serif" font-size="48" font-weight="600" fill="${accent}">${priceText}</text>`,
        ]
      : []),
    ...(proofText
      ? [
          `  <text x="108" y="840" font-family="Source Sans 3, system-ui, sans-serif" font-size="32" fill="${ink}">${proofText}</text>`,
        ]
      : []),
    `  <rect x="108" y="896" width="380" height="72" rx="12" fill="${accent}" />`,
    `  <text x="148" y="944" font-family="Source Sans 3, system-ui, sans-serif" font-size="32" font-weight="700" fill="${paper}">${escapeSvgText(adSpec.overlay.cta || "Consultar por WhatsApp")}</text>`,
    `</svg>`,
  ].join("\n");

  const svgVertical = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">`,
    `  <rect x="${VERTICAL_SAFE_ZONE.minX}" y="1180" width="${VERTICAL_SAFE_ZONE.maxX - VERTICAL_SAFE_ZONE.minX}" height="220" rx="18" fill="${ink}" fill-opacity="0.92" />`,
    `  <text x="${VERTICAL_SAFE_ZONE.minX + 36}" y="1305" font-family="Source Sans 3, system-ui, sans-serif" font-size="46" font-weight="700" fill="${paper}">${escapeSvgText(input.script.slice(0, 56))}</text>`,
    `</svg>`,
  ].join("\n");

  const inVid = input.inputVideoPath?.trim() || "input_clean_9x16.mp4";
  const inAud = input.audioPath?.trim() || "voice_elevenlabs.mp3";
  const outMp4 = input.outputMp4Path?.trim() || "output_zokral_clean.mp4";

  const ffmpegArgs = [
    "-y",
    "-i",
    inVid,
    "-i",
    inAud,
    "-vf",
    `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920`,
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-shortest",
    outMp4,
  ];

  return {
    status: contrast >= 4.5 ? "ready" : "invalid_contrast",
    reason:
      contrast >= 4.5
        ? "Pipeline de render listo con contraste WCAG AA, zona segura 9:16 y WeakHookError verificado."
        : `Contraste insuficiente (${contrast}:1 < 4.5:1) entre ${ink} y ${paper}.`,
    ffmpeg_available_in_path: ffmpegAvailable,
    ad_overlay_svg_1080x1080: svg1080,
    vertical_safe_zone_svg_1080x1920: svgVertical,
    hyperframes_project: project,
    ffmpeg_render_args: ffmpegArgs,
    ffmpeg_command_preview: `ffmpeg ${ffmpegArgs.join(" ")}`,
  };
}
