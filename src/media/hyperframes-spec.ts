import crypto from "node:crypto";
import { CreativeBrief, VideoProject, nowUtc } from "../contracts/index.js";
import { calculateContrastRatio } from "../branding/audit.js";

export class UnsafeZoneError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeZoneError";
  }
}

export class ProhibitedClaimError extends Error {
  constructor(claim: string) {
    super(`El guion incluye una afirmación prohibida en el brief: "${claim}" (O18).`);
    this.name = "ProhibitedClaimError";
  }
}

export class WatermarkPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WatermarkPolicyError";
  }
}

export class LowContrastError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LowContrastError";
  }
}

export class WeakHookError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WeakHookError";
  }
}

const GENERIC_SLOW_INTRO_REGEX =
  /^\s*(?:hola\s+(?:chicos|todos|amigos|gente|a\s+todos)|bienvenidos\s+a|hello\s+guys|welcome\s+back)\b/i;

/**
 * Universal 9:16 (1080x1920) safe-zone box derived in Lote 02 (MC-31)
 * for Instagram Reels, TikTok, and YouTube Shorts overlays.
 */
export const VERTICAL_SAFE_ZONE = {
  canvasWidth: 1080,
  canvasHeight: 1920,
  minX: 60,
  maxX: 930, // leaves >=150px clear on right interaction rail
  minY: 220, // leaves top status/search bar clear
  maxY: 1580, // leaves bottom caption/handle/CTA area clear
} as const;

export interface CaptionBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViralityPlanInput {
  targetPlatform: "instagram_reels" | "tiktok" | "youtube_shorts" | "cross_platform";
  arousalDriver:
    | "awe"
    | "humor_excitement"
    | "practical_value"
    | "social_currency"
    | "righteous_indignation";
  shareTrigger: string;
  spokenKeyword?: string;
  watermarkFreeVerified?: boolean;
  zeroSecondMotionVerified?: boolean;
  zeroSecondVisualAction?: string;
  patternInterruptSeconds?: number;
}

export interface BuildHyperFramesInput {
  brief: CreativeBrief;
  actor: string;
  script: string;
  captionPlacement: CaptionBox;
  styleReferenceName?: string;
  assetIds: string[];
  sfxNames?: string[];
  voiceSource?: string;
  costEntryIds?: string[];
  viralityPlan?: ViralityPlanInput;
  captionColors?: {
    textHex: string;
    backgroundHex: string;
  };
}

/**
 * Builds a deterministic HyperFrames VideoProject (O20) enforcing O18 prohibited claims
 * and cross-platform 9:16 UI safe zones (MC-31) before rendering.
 */
export function buildHyperFramesProject(
  input: BuildHyperFramesInput
): VideoProject {
  const lowerScript = input.script.toLowerCase();
  for (const forbidden of input.brief.prohibited_claims) {
    if (lowerScript.includes(forbidden.toLowerCase())) {
      throw new ProhibitedClaimError(forbidden);
    }
  }

  const box = input.captionPlacement;
  if (
    box.x < VERTICAL_SAFE_ZONE.minX ||
    box.x + box.width > VERTICAL_SAFE_ZONE.maxX ||
    box.y < VERTICAL_SAFE_ZONE.minY ||
    box.y + box.height > VERTICAL_SAFE_ZONE.maxY
  ) {
    throw new UnsafeZoneError(
      `Subtítulos/texto fuera de zona segura 9:16 (${box.x},${box.y} ${box.width}x${box.height}). Límites seguros: X[${VERTICAL_SAFE_ZONE.minX}..${VERTICAL_SAFE_ZONE.maxX}], Y[${VERTICAL_SAFE_ZONE.minY}..${VERTICAL_SAFE_ZONE.maxY}].`
    );
  }

  if (GENERIC_SLOW_INTRO_REGEX.test(input.script)) {
    throw new WeakHookError(
      "La retención se decide desde el segundo 0–1 (MC-112): elimina saludos lentos ('Hola chicos / bienvenidos') y arranca directo en medio de la acción o afirmación visual."
    );
  }

  if (
    input.viralityPlan &&
    input.viralityPlan.watermarkFreeVerified === false
  ) {
    throw new WatermarkPolicyError(
      "Reels y YouTube Shorts penalizan videos reciclados con marca de agua (MC-86 / MC-112): exporta limpio desde HyperFrames sin watermark."
    );
  }

  if (
    input.viralityPlan &&
    (input.viralityPlan.zeroSecondMotionVerified === false ||
      (input.viralityPlan.zeroSecondVisualAction !== undefined &&
        !input.viralityPlan.zeroSecondVisualAction.trim()))
  ) {
    throw new WeakHookError(
      "La retención se pierde en los primeros 1.0–1.5s si el frame 0 es estático (MC-112): define un movimiento o acción visual visible desde el segundo 0 (`zeroSecondVisualAction`) y marca `zeroSecondMotionVerified: true`."
    );
  }

  const platformHookWindowMap: Record<ViralityPlanInput["targetPlatform"], { hook_window_seconds: number; primary_driver: string; text_anchor_max_seconds: number }> = {
    instagram_reels: { hook_window_seconds: 1.0, primary_driver: "dm_sends_per_reach", text_anchor_max_seconds: 0.5 },
    tiktok: { hook_window_seconds: 1.5, primary_driver: "completion_rate_and_comments", text_anchor_max_seconds: 0.5 },
    youtube_shorts: { hook_window_seconds: 2.0, primary_driver: "hook_retention_and_watch_page", text_anchor_max_seconds: 0.5 },
    cross_platform: { hook_window_seconds: 1.0, primary_driver: "strictest_subsecond_retention", text_anchor_max_seconds: 0.5 },
  };

  let captionContrastRatio: number | null = null;
  if (input.captionColors) {
    captionContrastRatio = calculateContrastRatio(
      input.captionColors.textHex,
      input.captionColors.backgroundHex
    );
    if (captionContrastRatio < 4.5) {
      throw new LowContrastError(
        `Contraste insuficiente en subtítulos (${captionContrastRatio}:1 < 4.5:1 WCAG AA, MC-58/MC-92). Ajusta color o agrega scrim oscuro.`
      );
    }
  }

  const ts = nowUtc();
  return {
    id: `vproj_${crypto.randomUUID().slice(0, 12)}`,
    workspace_id: input.brief.workspace_id,
    schema_version: "1.0",
    created_at: ts,
    updated_at: ts,
    created_by: input.actor,
    business_id: input.brief.business_id,
    brief_id: input.brief.id,
    asset_ids: input.assetIds,
    timeline_version: 1,
    script: input.script,
    caption_track: `safezone_${box.x}_${box.y}_${box.width}x${box.height}`,
    audio_plan: {
      voice_source: input.voiceSource ?? "elevenlabs_or_recorded",
      sfx: input.sfxNames ?? [],
      ...(input.viralityPlan?.spokenKeyword
        ? { social_search_spoken_keyword: input.viralityPlan.spokenKeyword }
        : {}),
    },
    render_settings: {
      engine: "hyperframes",
      width: VERTICAL_SAFE_ZONE.canvasWidth,
      height: VERTICAL_SAFE_ZONE.canvasHeight,
      fps: 30,
      style_reference: input.styleReferenceName ?? "clean_native_default",
      safe_zone_verified: true,
      ...(captionContrastRatio !== null
        ? { caption_contrast_ratio: captionContrastRatio, wcag_aa_verified: true }
        : {}),
      ...(input.viralityPlan
        ? {
            virality_plan: {
              target_platform: input.viralityPlan.targetPlatform,
              arousal_driver: input.viralityPlan.arousalDriver,
              share_trigger: input.viralityPlan.shareTrigger,
              watermark_free_verified: input.viralityPlan.watermarkFreeVerified ?? true,
              zero_second_motion_required: true,
              zero_second_visual_action:
                input.viralityPlan.zeroSecondVisualAction?.trim() ||
                "action_from_frame_0_recommended",
              pattern_interrupt_cadence_seconds:
                input.viralityPlan.patternInterruptSeconds ?? 2.5,
              ...platformHookWindowMap[input.viralityPlan.targetPlatform],
            },
          }
        : {}),
    },
    tool_versions: {
      hyperframes: "cli_1.x",
    },
    cost_entry_ids: input.costEntryIds ?? [],
  };
}
