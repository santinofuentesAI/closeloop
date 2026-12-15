import type { Offer } from "../../contracts/index.js";
import { AgentCrm } from "../../crm/agent-crm.js";
import { contactToken } from "../../crm/contact-token.js";
import type { MarketingStore } from "../../workflows/store.js";
import { sanitizeUntrustedText } from "../apify/research.js";

export type TikTokLiveEventType = "comment" | "gift" | "join";

export interface TikTokLiveEventInput {
  workspaceId: string;
  businessId: string;
  roomId: string;
  eventId: string;
  eventType: TikTokLiveEventType;
  viewerHandle: string;
  commentText?: string | null;
  giftName?: string | null;
  giftDiamonds?: number | null;
}

export interface TikTokLiveEventResult {
  status: "lead_captured" | "ignored_non_buying" | "gift_acknowledged";
  sanitized_comment: string | null;
  buying_intent_detected: boolean;
  lead_id: string | null;
  suggested_live_reply: string | null;
  security_note: string;
}

export interface TikTokRtmpPipelineInput {
  tiktokUsername: string;
  loopVideoPath: string;
  rtmpServerUrl?: string | null;
  streamKey?: string | null;
  resolution?: "1080x1920" | "720x1280";
  videoBitrateKbps?: number;
}

export interface TikTokRtmpPipelineResult {
  status: "ready" | "missing_stream_key";
  reason: string;
  ffmpeg_command_template: string;
  node_listener_snippet: string;
  platform_compliance_warnings: string[];
}

const BUY_INTENT_RE =
  /\b(precio|cuanto|cuánto|vale|quiero|info|informacion|información|link|enlace|comprar|pedido|envio|envío|whatsapp|disponible|yo)\b/i;

function formatOfferPrice(offer: Offer | null): string | null {
  if (!offer?.price_basis) return null;
  const divisor = Math.pow(10, offer.price_basis.scale);
  return `${(offer.price_basis.amount_minor / divisor).toFixed(0)} ${offer.price_basis.currency}`;
}

/**
 * Processes real-time events from TikTok-Live-Connector / isaackogan/TikTokLive safely (G12 + G01),
 * capturing high-intent live viewers into native SQLite CRM with honest verified offer pricing.
 */
export function processTikTokLiveCommerceEvent(
  store: MarketingStore,
  input: TikTokLiveEventInput
): TikTokLiveEventResult {
  const cleanComment = input.commentText
    ? sanitizeUntrustedText(input.commentText.trim().slice(0, 220))
    : null;
  const cleanHandle =
    input.viewerHandle
      .trim()
      .replace(/^@+/, "")
      .replace(/[^a-zA-Z0-9._-]/g, "")
      .slice(0, 64) || "anon";

  const offers = store.listEntities<Offer>(input.workspaceId, input.businessId, "O03_Offer");
  const primaryOffer =
    offers.find((o) => o.approval_status === "approved") ?? offers[0] ?? null;

  if (input.eventType === "gift") {
    return {
      status: "gift_acknowledged",
      sanitized_comment: cleanComment,
      buying_intent_detected: false,
      lead_id: null,
      suggested_live_reply: `Gracias @${cleanHandle} por el regalo en el Live.`,
      security_note: "Evento neutralizado G12; regalo no registrado como venta comercial (O26).",
    };
  }

  const intent =
    input.eventType === "comment" && Boolean(cleanComment && BUY_INTENT_RE.test(cleanComment));
  if (!intent) {
    return {
      status: "ignored_non_buying",
      sanitized_comment: cleanComment,
      buying_intent_detected: false,
      lead_id: null,
      suggested_live_reply: null,
      security_note: "Sin intención explícita de compra en el comentario.",
    };
  }

  const handleToken = contactToken(input.businessId, `tiktok:${cleanHandle}`);
  const crm = new AgentCrm(store);
  const intake = crm.intakeLead({
    workspaceId: input.workspaceId,
    businessId: input.businessId,
    actor: "connector:tiktok_live",
    providerLeadId: `ttlive:${input.roomId}:${input.eventId}`,
    contactReference: handleToken,
    sourceIds: ["tiktok_live", `tiktok_room:${input.roomId}`],
    campaignIds: [input.roomId],
    consentBasis: "public_live_comment_inquiry",
    selfReportedAttribution: "tiktok_live",
    idempotencyKey: `ttlive:${input.businessId}:${input.roomId}:${input.eventId}`,
  });

  if (cleanComment) {
    crm.transitionLeadStatus({
      workspaceId: input.workspaceId,
      businessId: input.businessId,
      leadId: intake.lead.id,
      newStatus: "validated",
      actor: "connector:tiktok_live",
      evidenceReference: `ttlive_comment:${input.roomId}:${input.eventId}`,
      idempotencyKey: `ttlive_note:${input.businessId}:${input.roomId}:${input.eventId}`,
      qualificationNotes: {
        room_id: input.roomId,
        comment_excerpt: cleanComment,
        utm_content: "tiktok_live",
      },
    });
  }

  const formattedPrice = formatOfferPrice(primaryOffer);
  const offerName = primaryOffer?.deliverable ?? null;
  const offerReply =
    offerName && formattedPrice
      ? `${offerName} está en ${formattedPrice}. Escríbenos directo desde el link del perfil.`
      : offerName
        ? `Sobre ${offerName}, te atendemos por el link directo del perfil.`
        : "Escríbenos desde el link del perfil y te pasamos la ficha completa.";

  return {
    status: "lead_captured",
    sanitized_comment: cleanComment,
    buying_intent_detected: true,
    lead_id: intake.lead.id,
    suggested_live_reply: `@${cleanHandle} ${offerReply}`,
    security_note: "Handle tokenizado (PII protegida) e inyección neutralizada (G12).",
  };
}

/**
 * Generates an honest 9:16 24/7 FFmpeg RTMP playout command and TikTok-Live-Connector listener
 * starter without inventing stream keys or bypassing TikTok LIVE eligibility checks.
 */
export function buildTikTokLiveRtmpPipeline(input: TikTokRtmpPipelineInput): TikTokRtmpPipelineResult {
  const res = input.resolution ?? "1080x1920";
  const [w, h] = res.split("x");
  const bitrate = input.videoBitrateKbps ?? 3000;
  const cleanUser =
    input.tiktokUsername
      .trim()
      .replace(/^@+/, "")
      .replace(/[^a-zA-Z0-9._-]/g, "")
      .slice(0, 64) || "mi_cuenta";
  const server = (input.rtmpServerUrl ?? "rtmp://push.tiktokv.com/live/").replace(/\/+$/, "");
  const hasKey = Boolean(input.streamKey && input.streamKey.trim());
  const keyPlaceholder = hasKey ? "<REDACTED_STREAM_KEY>" : "<TIKTOK_STREAM_KEY>";

  const ffmpegCmd = [
    "ffmpeg -stream_loop -1 -re",
    `-i "${input.loopVideoPath}"`,
    `-vf "scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2"`,
    `-c:v libx264 -preset veryfast -b:v ${bitrate}k -maxrate ${bitrate}k -bufsize ${bitrate * 2}k -pix_fmt yuv420p -g 60`,
    "-c:a aac -b:a 128k -ar 44100",
    `-f flv "${server}/${keyPlaceholder}"`,
  ].join(" ");

  const nodeListenerSnippet = [
    `import { WebcastPushConnection } from "tiktok-live-connector";`,
    `const live = new WebcastPushConnection("${cleanUser}");`,
    `await live.connect();`,
    `live.on("comment", (data) => { /* enviar a tiktok_live_process_event */ console.log(data.uniqueId, data.comment); });`,
  ].join("\n");

  return {
    status: hasKey ? "ready" : "missing_stream_key",
    reason: hasKey
      ? `Pipeline RTMP ${res} y listener TikTok-Live-Connector listos para @${cleanUser} (clave redactada en salida).`
      : "Falta stream_key real de TikTok LIVE Producer; se entrega plantilla segura sin ejecutar emisión.",
    ffmpeg_command_template: ffmpegCmd,
    node_listener_snippet: nodeListenerSnippet,
    platform_compliance_warnings: [
      "TikTok exige cuenta elegible con acceso LIVE (usualmente 1,000+ seguidores o TikTok Shop) para emitir vía RTMP.",
      "Los loops 100% pregrabados sin interacción real pueden sufrir limitación de alcance o bloqueo de regalos en moderación.",
      "Nunca guardes ni imprimas tu RTMP stream_key dentro del repositorio Git (G07).",
    ],
  };
}
