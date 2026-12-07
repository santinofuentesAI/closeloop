import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { HubSpotOptionalAdapter } from "../../src/connectors/hubspot/crm-adapter.js";
import {
  generateElevenLabsAudio,
  DeprecatedAudioModelError,
} from "../../src/connectors/elevenlabs/audio.js";
import {
  buildHyperFramesProject,
  UnsafeZoneError,
  ProhibitedClaimError,
  WatermarkPolicyError,
  LowContrastError,
  WeakHookError,
} from "../../src/media/hyperframes-spec.js";
import { CreativeBrief, Lead, Sale } from "../../src/contracts/index.js";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mkt-agents-p4-"));
after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const BASE = {
  workspace_id: "ws_1",
  business_id: "biz_1",
  schema_version: "1.0",
  created_at: "2026-12-01T12:00:00Z",
  updated_at: "2026-12-01T12:00:00Z",
  created_by: "user:santino",
};

describe("Optional HubSpot Adapter, ElevenLabs Audio & HyperFrames Safe-Zone Spec (P4 / P5)", () => {
  it("syncs lead and verified sale to HubSpot CRM v3 when token is provided and rejects cross-business mismatch", async () => {
    const calls: string[] = [];
    const mockFetch: typeof fetch = async (url) => {
      calls.push(String(url));
      return new Response(JSON.stringify({ id: "hs_obj_42" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    };

    const adapter = new HubSpotOptionalAdapter({
      accessToken: "pat-na1-test",
      businessId: "biz_1",
      fetchImpl: mockFetch,
    });

    const lead: Lead = {
      ...BASE,
      id: "lead_1",
      provider_lead_id: "ctwa_1",
      contact_reference: "private://c/1",
      received_at: "2026-12-01T12:00:00Z",
      source_ids: ["meta_ctwa"],
      campaign_ids: ["camp_1"],
      consent_basis: "inbound_whatsapp",
      dedup_status: "unique",
      qualification_status: "qualified",
      owner: "agent:crm",
    };

    const leadSync = await adapter.syncLead("biz_1", lead);
    assert.equal(leadSync.remoteId, "hs_obj_42");
    assert.ok(calls[0]?.includes("/crm/v3/objects/contacts"));

    await assert.rejects(
      () => adapter.syncLead("biz_other", lead),
      /aislamiento|business/i
    );

    const sale: Sale = {
      ...BASE,
      id: "sale_1",
      lead_ids: ["lead_1"],
      external_sale_key: "inv_1",
      new_customer_status: "new",
      confirmed_at: "2026-12-01T13:00:00Z",
      confirmation_basis: "crm_human_confirmed_invoice",
      net_revenue: { amount_minor: 5000000, currency: "CRC", scale: 2 },
      variable_cost: null,
      refunds: { amount_minor: 0, currency: "CRC", scale: 2 },
      attribution_records: [],
    };
    const saleSync = await adapter.syncSale("biz_1", sale);
    assert.equal(saleSync.remoteId, "hs_obj_42");
    assert.ok(calls[1]?.includes("/crm/v3/objects/deals"));
  });

  it("blocks deprecated eleven_text_to_sound_v2 (KT10/R14) and saves ElevenLabs TTS audio as O19 MediaAsset", async () => {
    await assert.rejects(
      () =>
        generateElevenLabsAudio({
          workspaceId: "ws_1",
          businessId: "biz_1",
          actor: "agent:media",
          mode: "sfx",
          modelId: "eleven_text_to_sound_v2",
          text: "whoosh transition",
          outputDir: tmpDir,
          apiKey: "xi-test",
        }),
      DeprecatedAudioModelError
    );

    const mockFetch: typeof fetch = async () =>
      new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { "content-type": "audio/mpeg" },
      });

    const asset = await generateElevenLabsAudio({
      workspaceId: "ws_1",
      businessId: "biz_1",
      actor: "agent:media",
      mode: "tts",
      voiceId: "voice_es_1",
      modelId: "eleven_multilingual_v2",
      text: "Evaluacion clara desde veinticinco mil colones.",
      consentReference: "consent_voice_owner_01",
      outputDir: tmpDir,
      apiKey: "xi-test",
      fetchImpl: mockFetch,
    });

    assert.equal(asset.kind, "audio");
    assert.ok(asset.hash.startsWith("sha256:"));
    assert.ok(fs.existsSync(asset.private_uri));
  });

  it("enforces universal 9:16 safe zone (MC-31) and prohibited claims (O18) in HyperFrames project builder", () => {
    const brief: CreativeBrief = {
      ...BASE,
      id: "brief_1",
      experiment_id: "exp_1",
      offer_id: "offer_1",
      brand_version: 1,
      audience: "adultos_gam",
      message: "Precio transparente desde el inicio.",
      evidence_ids: ["ev_1"],
      cta: "Escribenos por WhatsApp",
      format: "vertical_9_16",
      required_assets: ["asset_audio_1"],
      prohibited_claims: ["resultado garantizado 100%"],
    };

    assert.throws(
      () =>
        buildHyperFramesProject({
          brief,
          actor: "agent:media",
          script: "Resultado garantizado 100% en 2 dias.",
          captionPlacement: { x: 105, y: 400, width: 870, height: 120 },
          styleReferenceName: "estilo_dinamico_v1",
          assetIds: ["asset_audio_1"],
        }),
      ProhibitedClaimError
    );

    // Caption placed in TikTok/Reels bottom UI dead zone (y + height > 1580)
    assert.throws(
      () =>
        buildHyperFramesProject({
          brief,
          actor: "agent:media",
          script: "Conoce el precio real antes de agendar.",
          captionPlacement: { x: 105, y: 1550, width: 870, height: 200 },
          styleReferenceName: "estilo_dinamico_v1",
          assetIds: ["asset_audio_1"],
        }),
      UnsafeZoneError
    );

    const project = buildHyperFramesProject({
      brief,
      actor: "agent:media",
      script: "Conoce el precio real antes de agendar.",
      captionPlacement: { x: 60, y: 1100, width: 870, height: 180 },
      styleReferenceName: "estilo_dinamico_v1",
      assetIds: ["asset_audio_1"],
      viralityPlan: {
        targetPlatform: "instagram_reels",
        arousalDriver: "practical_value",
        shareTrigger: "enviaselo_a_quien_cotiza_sin_precio",
        spokenKeyword: "implantes dentales San Jose",
        watermarkFreeVerified: true,
        zeroSecondMotionVerified: true,
        zeroSecondVisualAction: "Corte en movimiento abriendo caja + subtítulo ancla 0.3s",
      },
    });
    assert.equal(project.render_settings.engine, "hyperframes");
    assert.equal(project.render_settings.width, 1080);
    assert.equal(project.render_settings.height, 1920);
    assert.equal(
      project.audio_plan.social_search_spoken_keyword,
      "implantes dentales San Jose"
    );

    assert.throws(
      () =>
        buildHyperFramesProject({
          brief,
          actor: "agent:media",
          script: "Conoce el precio real antes de agendar.",
          captionPlacement: { x: 60, y: 1100, width: 870, height: 180 },
          assetIds: ["asset_audio_1"],
          viralityPlan: {
            targetPlatform: "youtube_shorts",
            arousalDriver: "awe",
            shareTrigger: "comparativa_precios",
            watermarkFreeVerified: false,
          },
        }),
      WatermarkPolicyError
    );

    assert.throws(
      () =>
        buildHyperFramesProject({
          brief,
          actor: "agent:media",
          script: "Conoce el precio real antes de agendar.",
          captionPlacement: { x: 60, y: 1100, width: 870, height: 180 },
          assetIds: ["asset_audio_1"],
          captionColors: { textHex: "#E2E8F0", backgroundHex: "#FFFFFF" },
        }),
      LowContrastError
    );

    const viralityMeta = (project.render_settings as Record<string, Record<string, unknown>>)
      .virality_plan;
    assert.ok(viralityMeta);
    assert.equal(viralityMeta.hook_window_seconds, 1.0);
    assert.equal(viralityMeta.zero_second_motion_required, true);
    assert.equal(
      viralityMeta.zero_second_visual_action,
      "Corte en movimiento abriendo caja + subtítulo ancla 0.3s"
    );
    assert.equal(viralityMeta.pattern_interrupt_cadence_seconds, 2.5);

    assert.throws(
      () =>
        buildHyperFramesProject({
          brief,
          actor: "agent:media",
          script: "Hola chicos, bienvenidos a otro video sobre implantes.",
          captionPlacement: { x: 60, y: 1100, width: 870, height: 180 },
          assetIds: ["asset_audio_1"],
        }),
      WeakHookError
    );

    assert.throws(
      () =>
        buildHyperFramesProject({
          brief,
          actor: "agent:media",
          script: "Conoce el precio real antes de agendar.",
          captionPlacement: { x: 60, y: 1100, width: 870, height: 180 },
          assetIds: ["asset_audio_1"],
          viralityPlan: {
            targetPlatform: "tiktok",
            arousalDriver: "practical_value",
            shareTrigger: "enviaselo_a_tu_socio",
            zeroSecondMotionVerified: false,
          },
        }),
      WeakHookError
    );
  });
});
