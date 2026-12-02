import crypto from "node:crypto";
import { CreativeBrief, VideoProject, nowUtc } from "../contracts/index.js";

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
    },
    render_settings: {
      engine: "hyperframes",
      width: VERTICAL_SAFE_ZONE.canvasWidth,
      height: VERTICAL_SAFE_ZONE.canvasHeight,
      fps: 30,
      style_reference: input.styleReferenceName ?? "clean_native_default",
      safe_zone_verified: true,
    },
    tool_versions: {
      hyperframes: "cli_1.x",
    },
    cost_entry_ids: input.costEntryIds ?? [],
  };
}
