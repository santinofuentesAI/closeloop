import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { MediaAsset, nowUtc } from "../../contracts/index.js";

export class DeprecatedAudioModelError extends Error {
  constructor(modelId: string) {
    super(
      `Modelo retirado o no recomendado: ${modelId} (ver R14 / KT10: eleven_text_to_sound_v2 anunciado para retiro el 2027-03-01).`
    );
    this.name = "DeprecatedAudioModelError";
  }
}

export interface ElevenLabsAudioInput {
  workspaceId: string;
  businessId: string;
  actor: string;
  mode: "tts" | "sfx";
  text: string;
  voiceId?: string;
  modelId: string;
  consentReference?: string | null;
  outputDir: string;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

const DEPRECATED_MODELS = new Set(["eleven_text_to_sound_v2"]);

/**
 * Generates TTS voice or sound effects via ElevenLabs API (R13, R14),
 * saving audio locally in private storage with sha256 provenance as an O19 MediaAsset.
 */
export async function generateElevenLabsAudio(
  input: ElevenLabsAudioInput
): Promise<MediaAsset> {
  if (DEPRECATED_MODELS.has(input.modelId)) {
    throw new DeprecatedAudioModelError(input.modelId);
  }

  const apiKey = (input.apiKey ?? process.env.ELEVENLABS_API_KEY ?? "").trim();
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY no configurado (auth_required).");
  }

  const fetchFn = input.fetchImpl ?? fetch;
  let endpoint: string;
  let body: Record<string, unknown>;

  if (input.mode === "tts") {
    if (!input.voiceId) {
      throw new Error("voiceId requerido para generación TTS en ElevenLabs.");
    }
    endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(input.voiceId)}`;
    body = { text: input.text, model_id: input.modelId };
  } else {
    endpoint = "https://api.elevenlabs.io/v1/sound-generation";
    body = { text: input.text, model_id: input.modelId };
  }

  const res = await fetchFn(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "xi-api-key": apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`ElevenLabs devolvió HTTP ${res.status}`);
  }

  const bytes = Buffer.from(await res.arrayBuffer());
  const hash = `sha256:${crypto.createHash("sha256").update(bytes).digest("hex")}`;

  fs.mkdirSync(input.outputDir, { recursive: true });
  const fileName = `${input.mode}_${crypto.randomUUID().slice(0, 8)}.mp3`;
  const filePath = path.join(input.outputDir, fileName);
  fs.writeFileSync(filePath, bytes);

  const ts = nowUtc();
  return {
    id: `asset_${crypto.randomUUID().slice(0, 12)}`,
    workspace_id: input.workspaceId,
    schema_version: "1.0",
    created_at: ts,
    updated_at: ts,
    created_by: input.actor,
    business_id: input.businessId,
    scope: "business_private",
    kind: "audio",
    private_uri: filePath,
    hash,
    origin: `elevenlabs:${input.mode}:${input.modelId}`,
    rights_basis: "elevenlabs_commercial_plan_verify",
    allowed_destinations: ["meta_reels", "meta_feed", "tiktok", "youtube_shorts"],
    expiry: null,
    consent_reference: input.consentReference ?? null,
    technical_metadata: {
      byte_length: bytes.byteLength,
      model_id: input.modelId,
    },
  };
}
