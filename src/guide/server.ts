import http from "node:http";
import os from "node:os";
import path from "node:path";
import { buildAntiSlopLanding, LandingTone } from "../branding/landing-builder.js";
import {
  buildTikTokLiveRtmpPipeline,
  processTikTokLiveCommerceEvent,
  TikTokLiveEventType,
} from "../connectors/tiktok/live-commerce.js";
import { mineDatabaseReactivationAndLtv } from "../crm/database-reactivation.js";
import {
  attributeCreativeRevenue,
  registerCreativeAssetForAttribution,
} from "../media/creative-attribution.js";
import {
  AdCanvasFormat,
  ProAdStyleArchetype,
  renderProAdDesignStudio,
} from "../media/ad-design-studio.js";
import {
  buildAndRenderCollageMotion,
  MotionPalettePreset,
} from "../media/motion-engine.js";
import {
  RealityPanelReport,
  recordRealConversation,
  runProductRealityPanel,
} from "../validation/reality-panel.js";
import { MarketingStore } from "../workflows/store.js";
import { guidePage } from "./page.js";

const MAX_BODY = 64_000;

export function businessIdFromName(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40);
  return `biz_${slug || "mi_negocio"}`;
}

function wholeToMinor(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed * 100);
}

type StudioRequestBody = Record<string, unknown>;

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asOptionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function resolveBusinessId(parsed: StudioRequestBody): string {
  const explicit = asString(parsed.businessId).trim();
  if (explicit) return explicit;
  return businessIdFromName(asString(parsed.businessName));
}

export function handleGuideRequest(
  store: MarketingStore,
  method: string,
  reqPath: string,
  rawBody: string,
  workspaceId = "ws_guia"
): { status: number; body: unknown } {
  if (method === "GET" && (reqPath === "/" || reqPath === "/index.html")) {
    return { status: 200, body: guidePage() };
  }

  let parsed: StudioRequestBody = {};
  if (rawBody) {
    try {
      parsed = JSON.parse(rawBody) as StudioRequestBody;
    } catch {
      return { status: 400, body: { plain_summary: "No entendí el formulario. Vuelve a enviarlo." } };
    }
  }

  const businessName = asString(parsed.businessName);
  const businessId = resolveBusinessId(parsed);

  const seed = {
    workspaceId,
    businessId,
    actor: "dueno:guia",
    businessName,
    whatYouSell: asString(parsed.whatYouSell),
    whoBuys: asString(parsed.whoBuys),
    problemYouSolve: asString(parsed.problemYouSolve),
    countryCode: asString(parsed.countryCode, "CR") || "CR",
    priceMinor: wholeToMinor(parsed.priceWhole),
    costMinor: wholeToMinor(parsed.costWhole),
    fixedMonthlyMinor: wholeToMinor(parsed.fixedMonthlyWhole),
  };

  if (method === "POST" && reqPath === "/api/panel") {
    const report = runProductRealityPanel(store, seed);
    return { status: report.status === "ok" ? 200 : 400, body: { business_id: businessId, report } };
  }

  if (method === "POST" && reqPath === "/api/conversacion") {
    const saved = recordRealConversation(store, {
      workspaceId,
      businessId,
      actor: "dueno:guia",
      whoTheyAre: asString(parsed.whoTheyAre),
      whatTheyAlreadyDo: asString(parsed.whatTheyAlreadyDo),
      quoteAboutThePast: asString(parsed.quoteAboutThePast),
      whatTheyPaidLastTimeMinor: wholeToMinor(parsed.paidWhole),
      happenedInLast30Days: parsed.happenedInLast30Days === true,
    });
    const report: RealityPanelReport = runProductRealityPanel(store, seed);
    return {
      status: 200,
      body: {
        business_id: businessId,
        saved: {
          counts: saved.stored.counts,
          why: saved.stored.why,
        },
        report,
      },
    };
  }

  if (method === "POST" && reqPath === "/api/landing") {
    const landing = buildAntiSlopLanding({
      businessId,
      brandName: asString(parsed.brandName, businessName || "Mi Negocio"),
      niche: asString(parsed.niche, asString(parsed.whatYouSell, "Servicios locales")),
      cityOrCountry: asString(parsed.cityOrCountry, asString(parsed.countryCode, "Costa Rica")),
      headline: asString(parsed.headline, "Solución directa sin rodeos ni letras pequeñas"),
      valueProposition: asString(
        parsed.valueProposition,
        asString(parsed.problemYouSolve, "Atención verificada y cotización clara en minutos.")
      ),
      offerPriceText: asString(parsed.offerPriceText) || null,
      whatsappPhone: asString(parsed.whatsappPhone) || null,
      utmSource: asString(parsed.utmSource, "landing_studio"),
      utmContent: asString(parsed.utmContent) || null,
      tone: (asString(parsed.tone, "editorial_studio") as LandingTone) || "editorial_studio",
      proofFacts: [
        {
          label: "Cobertura",
          detail: asString(parsed.proof1, "Atención confirmada con alcance y precio por escrito."),
        },
        {
          label: "Respuesta",
          detail: asString(parsed.proof2, "Seguimiento directo por WhatsApp y CRM trazable."),
        },
      ],
      steps: [
        { title: "1. Cuéntanos tu caso", detail: "Dejas nombre, contacto y necesidad real." },
        { title: "2. Confirmamos alcance y tarifa", detail: "Sin sorpresas ni costos ocultos." },
        { title: "3. Ejecutamos con fecha fija", detail: "Entrega medible y comprobante formal." },
      ],
    });
    return { status: landing.status === "ready" ? 200 : 400, body: { business_id: businessId, landing } };
  }

  if (method === "POST" && reqPath === "/api/ad-preview") {
    const archetype = asString(parsed.archetype, "editorial_prestige") as ProAdStyleArchetype;
    const format = asString(parsed.format, "4:5") as AdCanvasFormat;
    const headline = asString(parsed.headline, "RESULTADO REAL");
    const result = renderProAdDesignStudio({
      archetype,
      format,
      brandName: asString(parsed.brandName, businessName || "Zokral Studio"),
      headline,
      subheadline: asString(parsed.subheadline, "Propuesta directa basada en hechos verificables."),
      priceText: asString(parsed.priceText) || null,
      ctaText: asString(parsed.ctaText, "Escríbenos hoy"),
    });

    let attribution = null;
    if (result.status === "ready" && parsed.registerForAttribution !== false) {
      try {
        attribution = registerCreativeAssetForAttribution(store, {
          workspace_id: workspaceId,
          business_id: businessId,
          title: headline,
          kind: "svg",
          private_uri: `studio://ad-preview/${businessId}/${archetype}`,
          archetype,
          channel: asString(parsed.channel, "instagram"),
          landing_url: asString(parsed.landingUrl) || undefined,
        });
      } catch {
        attribution = null;
      }
    }

    return {
      status: result.status === "ready" ? 200 : 400,
      body: {
        business_id: businessId,
        ad: result,
        attribution: attribution
          ? {
              asset_id: attribution.asset.id,
              utm_content: attribution.utm_content,
              tracked_landing_url: attribution.tracked_landing_url,
            }
          : null,
      },
    };
  }

  if (method === "POST" && reqPath === "/api/motion-blueprint") {
    const requestedPreset = asString(parsed.preset, "editorial_green");
    const validPresets = new Set<string>([
      "editorial_green",
      "crimson_alert",
      "cobalt_finance",
      "terracotta_luxury",
      "indigo_tech",
      "teal_clinic",
    ]);
    const preset = (
      validPresets.has(requestedPreset) ? requestedPreset : "editorial_green"
    ) as MotionPalettePreset;
    const hookText = asString(parsed.hookText, "LO QUE NADIE MIDE");
    const bodyText = asString(parsed.bodyText, "LAS VISTAS NO PAGAN NÓMINA. EL CIERRE SÍ.");
    const tmpDir = path.join(os.tmpdir(), "zokral-guide-motion", businessId);
    const motion = buildAndRenderCollageMotion(
      {
        title: asString(parsed.title, "Demo Zokral 60fps"),
        preset,
        fps: 60,
        outputDir: tmpDir,
        runQaNow: false,
        renderVideo: false,
      },
      [
        {
          id: 1,
          startSec: 0,
          endSec: 2.5,
          darkMode: true,
          overlayText: true,
          chico: "SEGUNDO 01",
          clave: hookText,
          sfxCue: "golpe",
        },
        {
          id: 2,
          startSec: 2.5,
          endSec: 6.0,
          darkMode: false,
          overlayText: false,
          chico: "DATO VERIFICABLE",
          clave: bodyText,
          sfxCue: "pasada",
        },
      ]
    );
    return { status: motion.status === "ready" ? 200 : 400, body: { business_id: businessId, motion } };
  }

  if (method === "POST" && reqPath === "/api/reactivation") {
    const result = mineDatabaseReactivationAndLtv(store, {
      workspaceId,
      businessId,
      dormantMinHours: asOptionalNumber(parsed.dormantMinHours),
      referralIncentiveText: asString(parsed.referralIncentiveText) || null,
    });
    return { status: 200, body: { business_id: businessId, reactivation: result } };
  }

  if (method === "POST" && reqPath === "/api/tiktok-live") {
    const mode = asString(parsed.mode, "event");
    if (mode === "rtmp") {
      const rtmp = buildTikTokLiveRtmpPipeline({
        tiktokUsername: asString(parsed.tiktokUsername, "mi_negocio"),
        loopVideoPath: asString(parsed.loopVideoPath, "./private/live_loop_9x16.mp4"),
        streamKey: asString(parsed.streamKey) || null,
      });
      return { status: 200, body: { business_id: businessId, tiktok_rtmp: rtmp } };
    }
    const eventResult = processTikTokLiveCommerceEvent(store, {
      workspaceId,
      businessId,
      roomId: asString(parsed.roomId, "room_studio"),
      eventId: asString(parsed.eventId, `ev_${Date.now()}`),
      eventType: (asString(parsed.eventType, "comment") as TikTokLiveEventType) || "comment",
      viewerHandle: asString(parsed.viewerHandle, "cliente_live"),
      commentText: asString(parsed.commentText, "Cuánto cuesta y tienen envío?"),
    });
    return { status: 200, body: { business_id: businessId, tiktok_event: eventResult } };
  }

  if (method === "POST" && reqPath === "/api/attribution") {
    const report = attributeCreativeRevenue(store, {
      workspace_id: workspaceId,
      business_id: businessId,
    });
    return { status: 200, body: { business_id: businessId, attribution: report } };
  }

  return { status: 404, body: { plain_summary: "Esa página no existe." } };
}

export function startGuideServer(options: {
  port?: number;
  dbPath?: string;
  workspaceId?: string;
} = {}): http.Server {
  const port = options.port ?? 4317;
  const store = new MarketingStore(options.dbPath ?? "./private/zokral.sqlite");
  const workspaceId = options.workspaceId ?? "ws_guia";
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        res.writeHead(413, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ plain_summary: "El mensaje es demasiado largo." }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const reqPath = (req.url ?? "/").split("?")[0] ?? "/";
      const outcome = handleGuideRequest(
        store,
        req.method ?? "GET",
        reqPath,
        Buffer.concat(chunks).toString("utf8"),
        workspaceId
      );
      const isHtml = typeof outcome.body === "string";
      res.writeHead(outcome.status, {
        "content-type": isHtml ? "text/html; charset=utf-8" : "application/json; charset=utf-8",
        "cache-control": "no-store",
      });
      res.end(isHtml ? outcome.body : JSON.stringify(outcome.body));
    });
  });
  server.listen(port, "127.0.0.1");
  return server;
}
