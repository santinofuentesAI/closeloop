import crypto from "node:crypto";
import { Business, Offer } from "../../contracts/index.js";
import { sanitizeUntrustedText } from "../apify/research.js";
import { AgentCrm } from "../../crm/agent-crm.js";
import { contactToken } from "../../crm/contact-token.js";
import { MarketingStore } from "../../workflows/store.js";

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Verifies Twilio's X-Twilio-Signature header using HMAC-SHA1 over full URL + sorted POST params
 * with constant-time comparison.
 */
export function verifyTwilioSignature(
  authToken: string,
  fullUrl: string,
  params: Record<string, string>,
  signatureHeader: string
): boolean {
  if (!authToken.trim() || !signatureHeader.trim()) return false;
  const sortedKeys = Object.keys(params).sort();
  let payload = fullUrl;
  for (const key of sortedKeys) {
    payload += `${key}${params[key] ?? ""}`;
  }
  const expected = crypto
    .createHmac("sha1", authToken)
    .update(payload, "utf8")
    .digest("base64");
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signatureHeader.trim(), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export interface TwilioInboundVoiceInput {
  workspaceId: string;
  businessId: string;
  fromNumber: string;
  callSid: string;
  speechResult?: string | null;
  digits?: string | null;
  actionCallbackUrl?: string | null;
  language?: string;
}

export interface TwilioInboundVoiceResult {
  status: "ok" | "invalid_input";
  contact_token: string | null;
  lead_id: string | null;
  deduplicated: boolean;
  detected_intent: "price" | "appointment" | "human_agent" | "general";
  twiml: string;
  sla_alert: string;
}

/**
 * Handles an inbound Twilio Programmable Voice call: tokenizes caller PII, logs lead in CRM (O24),
 * answers transparently with real Offer price when available (never inventing figures G04),
 * and emits valid XML-escaped TwiML.
 */
export function handleTwilioInboundVoice(
  store: MarketingStore,
  input: TwilioInboundVoiceInput
): TwilioInboundVoiceResult {
  const from = input.fromNumber.trim();
  const callSid = input.callSid.trim();
  if (!from || !callSid) {
    return {
      status: "invalid_input",
      contact_token: null,
      lead_id: null,
      deduplicated: false,
      detected_intent: "general",
      twiml: `<?xml version="1.0" encoding="UTF-8"?><Response><Say language="es-MX">Gracias por llamar.</Say><Hangup/></Response>`,
      sla_alert: "fromNumber y callSid requeridos.",
    };
  }

  const token = contactToken(input.businessId, from);
  const crm = new AgentCrm(store);
  const intake = crm.intakeLead({
    workspaceId: input.workspaceId,
    businessId: input.businessId,
    actor: "webhook:twilio_voice",
    providerLeadId: callSid,
    contactReference: token,
    sourceIds: ["twilio_inbound_voice"],
    campaignIds: [],
    consentBasis: "inbound_phone_call",
    selfReportedAttribution: null,
    idempotencyKey: `twilio_call_${callSid}`,
  });

  const biz = store.getEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    input.businessId
  );
  const offers = store.listEntities<Offer>(
    input.workspaceId,
    input.businessId,
    "O03_Offer"
  );
  const primaryOffer = offers[0] ?? null;
  const bizName = biz?.name ?? input.businessId;
  const lang = input.language ?? "es-MX";

  const speechClean = input.speechResult ? sanitizeUntrustedText(input.speechResult) : "";
  const digits = input.digits?.trim() ?? "";
  let intent: TwilioInboundVoiceResult["detected_intent"] = "general";
  if (digits === "1" || /precio|costo|cotiz|tarifa/i.test(speechClean)) {
    intent = "price";
  } else if (digits === "2" || /cita|agendar|horario|reserv/i.test(speechClean)) {
    intent = "appointment";
  } else if (digits === "0" || /asesor|persona|humano/i.test(speechClean)) {
    intent = "human_agent";
  }

  const priceLine = primaryOffer?.price_basis
    ? `Nuestro servicio principal de ${primaryOffer.deliverable} inicia en ${primaryOffer.price_basis.currency} ${(primaryOffer.price_basis.amount_minor / 100).toFixed(2)}.`
    : `En ${bizName} cotizamos según alcance exacto sin costos ocultos.`;

  const spoken =
    intent === "price"
      ? `${priceLine} Te enviamos las opciones por WhatsApp ahora mismo.`
      : intent === "appointment"
      ? `Con gusto agendamos tu espacio en ${bizName}. Un asesor te escribirá por WhatsApp en menos de 5 minutos para confirmar horario.`
      : intent === "human_agent"
      ? `Conectando tu solicitud con el equipo de ${bizName}.`
      : `Gracias por comunicarte con ${bizName}. Presiona 1 para precios claros, 2 para agendar cita o 0 para hablar con una persona.`;

  const gatherAttr = input.actionCallbackUrl?.trim()
    ? ` action="${escapeXml(input.actionCallbackUrl.trim())}" method="POST"`
    : "";

  const twiml =
    intent === "general"
      ? `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Gather input="dtmf speech" numDigits="1" timeout="5"${gatherAttr}>\n    <Say language="${escapeXml(lang)}">${escapeXml(spoken)}</Say>\n  </Gather>\n  <Say language="${escapeXml(lang)}">Te responderemos por WhatsApp en minutos.</Say>\n</Response>`
      : `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Say language="${escapeXml(lang)}">${escapeXml(spoken)}</Say>\n  <Hangup/>\n</Response>`;

  return {
    status: "ok",
    contact_token: token,
    lead_id: intake.lead.id,
    deduplicated: intake.deduplicated,
    detected_intent: intent,
    twiml,
    sla_alert: `Llamada ${callSid} registrada (${token}). Responder seguimiento en <= 5 min.`,
  };
}

export interface SendTwilioMessageInput {
  channel: "whatsapp" | "sms";
  toNumber: string;
  body: string;
  fromNumber?: string;
  accountSid?: string;
  authToken?: string;
  within24hCustomerWindow?: boolean;
  contentSid?: string | null;
  sendLive?: boolean;
  fetchImpl?: typeof fetch;
}

export interface SendTwilioMessageResult {
  status: "sent" | "preview_only" | "auth_required" | "policy_blocked" | "provider_error";
  missing_reason: string;
  channel: "whatsapp" | "sms";
  recipient_masked: string;
  provider_message_sid: string | null;
  payload_preview: Record<string, string>;
}

function maskPhone(raw: string): string {
  const clean = raw.replace(/\s+/g, "");
  if (clean.length <= 4) return "****";
  return `${"*".repeat(Math.max(2, clean.length - 4))}${clean.slice(-4)}`;
}

/**
 * Dispatches or previews a Twilio SMS/WhatsApp message with pre-flight Meta 24h template
 * compliance enforcement and explicit auth_required without fabricating delivery (G02, G08).
 */
export async function sendTwilioMessage(
  input: SendTwilioMessageInput
): Promise<SendTwilioMessageResult> {
  const toRaw = input.toNumber.trim();
  const body = input.body.trim();
  const masked = maskPhone(toRaw);

  if (!toRaw || !body) {
    return {
      status: "policy_blocked",
      missing_reason: "toNumber y body son obligatorios.",
      channel: input.channel,
      recipient_masked: masked,
      provider_message_sid: null,
      payload_preview: {},
    };
  }

  // WhatsApp pre-flight compliance check: outside 24h customer care window requires pre-approved template ContentSid
  if (
    input.channel === "whatsapp" &&
    input.within24hCustomerWindow === false &&
    !input.contentSid?.trim()
  ) {
    return {
      status: "policy_blocked",
      missing_reason:
        "Ventana WhatsApp de 24h cerrada: se requiere contentSid de plantilla aprobada por Meta antes de enviar mensaje saliente (anti-bloqueo).",
      channel: input.channel,
      recipient_masked: masked,
      provider_message_sid: null,
      payload_preview: {},
    };
  }

  const fromRaw = (input.fromNumber ?? process.env.TWILIO_FROM_NUMBER ?? "").trim();
  const formattedTo =
    input.channel === "whatsapp" && !toRaw.startsWith("whatsapp:")
      ? `whatsapp:${toRaw}`
      : toRaw;
  const formattedFrom =
    input.channel === "whatsapp" && fromRaw && !fromRaw.startsWith("whatsapp:")
      ? `whatsapp:${fromRaw}`
      : fromRaw;

  const formPayload: Record<string, string> = {
    To: formattedTo,
    From: formattedFrom || "ENV_TWILIO_FROM_NUMBER",
    ...(input.contentSid?.trim()
      ? { ContentSid: input.contentSid.trim() }
      : { Body: body }),
  };

  if (!input.sendLive) {
    return {
      status: "preview_only",
      missing_reason: "Modo preview seguro activo (sendLive: true para despachar vía API Twilio).",
      channel: input.channel,
      recipient_masked: masked,
      provider_message_sid: null,
      payload_preview: {
        ...formPayload,
        To: input.channel === "whatsapp" ? `whatsapp:${masked}` : masked,
      },
    };
  }

  const sid = (input.accountSid ?? process.env.TWILIO_ACCOUNT_SID ?? "").trim();
  const token = (input.authToken ?? process.env.TWILIO_AUTH_TOKEN ?? "").trim();
  if (!sid || !token || !fromRaw) {
    return {
      status: "auth_required",
      missing_reason:
        "Faltan TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN o TWILIO_FROM_NUMBER para envío real (G02/G08).",
      channel: input.channel,
      recipient_masked: masked,
      provider_message_sid: null,
      payload_preview: {},
    };
  }

  const fetchFn = input.fetchImpl ?? fetch;
  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;
  const authHeader = `Basic ${Buffer.from(`${sid}:${token}`, "utf8").toString("base64")}`;

  try {
    const res = await fetchFn(endpoint, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(formPayload).toString(),
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as { sid?: string; message?: string };
    if (!res.ok) {
      return {
        status: "provider_error",
        missing_reason: `Twilio HTTP ${res.status}: ${data.message ?? "error"}`,
        channel: input.channel,
        recipient_masked: masked,
        provider_message_sid: null,
        payload_preview: {},
      };
    }
    return {
      status: "sent",
      missing_reason: "",
      channel: input.channel,
      recipient_masked: masked,
      provider_message_sid: data.sid ?? null,
      payload_preview: {
        ...formPayload,
        To: input.channel === "whatsapp" ? `whatsapp:${masked}` : masked,
      },
    };
  } catch (err) {
    return {
      status: "provider_error",
      missing_reason: err instanceof Error ? err.message : "twilio_network_error",
      channel: input.channel,
      recipient_masked: masked,
      provider_message_sid: null,
      payload_preview: {},
    };
  }
}
