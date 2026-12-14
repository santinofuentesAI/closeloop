import { Business, Lead, Offer, nowUtc } from "../contracts/index.js";
import { sanitizeUntrustedText } from "../connectors/apify/research.js";
import { AgentCrm } from "./agent-crm.js";
import { contactToken } from "./contact-token.js";
import { MarketingStore } from "../workflows/store.js";

export type InboundWhatsappIntent =
  | "price_inquiry"
  | "booking_request"
  | "payment_proof_sent"
  | "objection_or_doubt"
  | "general_interest";

export interface WhatsappInboundInput {
  workspaceId: string;
  businessId: string;
  actor?: string;
  fromPhoneOrRef: string;
  messageText: string;
  messageId?: string | null;
  ctwaClid?: string | null;
  utmSource?: string | null;
  campaignId?: string | null;
}

export interface WhatsappInboundResult {
  status: "processed" | "invalid_input";
  contact_token: string | null;
  lead_id: string | null;
  deduplicated: boolean;
  detected_intent: InboundWhatsappIntent;
  sanitized_message: string;
  sla_target_minutes: number;
  sla_alert: string;
  truthful_reply_draft: string;
  recommended_next_mcp_tool: string;
}

function classifyWhatsappIntent(text: string): InboundWhatsappIntent {
  const lower = text.toLowerCase();
  if (/(comprobante|sinpe|transfer|pagu[eé]|dep[oó]sito|recibo|spei|yappy|bizum)/i.test(lower)) {
    return "payment_proof_sent";
  }
  if (/(cita|agendar|horario|disponib|reservar|mañana|hoy a las)/i.test(lower)) {
    return "booking_request";
  }
  if (/(precio|cu[aá]nto cuesta|valor|cotiz|tarifa|mensualidad|costo)/i.test(lower)) {
    return "price_inquiry";
  }
  if (/(caro|duda|garant[ií]a|seguro|desconf|tiempo|pensarlo|no s[eé])/i.test(lower)) {
    return "objection_or_doubt";
  }
  return "general_interest";
}

/**
 * Processes an inbound WhatsApp Business (including CTWA click-to-WhatsApp ads) message:
 * tokenizes raw phone PII, neutralizes prompt injection (G12), ingests idempotently into CRM (O24),
 * detects intent, and generates an honest reply avoiding the "precio por inbox" anti-pattern (MC-61).
 */
export function processWhatsappInbound(
  store: MarketingStore,
  input: WhatsappInboundInput
): WhatsappInboundResult {
  const rawContact = input.fromPhoneOrRef.trim();
  const rawMessage = input.messageText.trim();
  if (!rawContact || !rawMessage) {
    return {
      status: "invalid_input",
      contact_token: null,
      lead_id: null,
      deduplicated: false,
      detected_intent: "general_interest",
      sanitized_message: "",
      sla_target_minutes: 5,
      sla_alert: "fromPhoneOrRef y messageText son obligatorios.",
      truthful_reply_draft: "",
      recommended_next_mcp_tool: "crm_get_summary",
    };
  }

  const actor = input.actor ?? "webhook:whatsapp_ctwa";
  const crm = new AgentCrm(store);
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
  const sanitized = sanitizeUntrustedText(rawMessage);
  const intent = classifyWhatsappIntent(rawMessage);
  const token = contactToken(input.businessId, rawContact);

  const sourceIds = input.ctwaClid
    ? ["meta_ctwa"]
    : input.utmSource?.trim()
    ? [input.utmSource.trim()]
    : ["whatsapp_inbound"];

  const intake = crm.intakeLead({
    workspaceId: input.workspaceId,
    businessId: input.businessId,
    actor,
    providerLeadId: input.ctwaClid?.trim() || input.messageId?.trim() || null,
    contactReference: token,
    sourceIds,
    campaignIds: input.campaignId?.trim() ? [input.campaignId.trim()] : [],
    consentBasis: "inbound_whatsapp_message",
    selfReportedAttribution: input.ctwaClid ? "Meta Click-to-WhatsApp" : input.utmSource ?? null,
    idempotencyKey:
      input.messageId?.trim() ||
      `wa_${token}_${Buffer.from(rawMessage.slice(0, 32)).toString("hex")}`,
  });

  const slaMins =
    typeof biz?.capacity?.response_sla_minutes === "number"
      ? biz.capacity.response_sla_minutes
      : 5;

  const priceStr = primaryOffer?.price_basis
    ? `${primaryOffer.price_basis.currency} ${(primaryOffer.price_basis.amount_minor / 100).toFixed(2)}`
    : null;
  const deliverable = primaryOffer?.deliverable ?? "nuestro servicio principal";
  const bizName = biz?.name ?? input.businessId;

  let replyDraft = "";
  let nextTool = "quote_create_interactive";

  if (intent === "payment_proof_sent") {
    replyDraft = `¡Gracias por enviar tu comprobante! Validamos la referencia en ${bizName} y te confirmamos de inmediato tu fecha/entrega.`;
    nextTool = "quote_accept_and_collect";
  } else if (intent === "price_inquiry") {
    replyDraft = priceStr
      ? `¡Hola! Con gusto: en ${bizName}, ${deliverable} tiene un valor base de ${priceStr}. Si quieres, te envío las 3 opciones (Esencial, Recomendado y Prioritario) para elegir la que mejor se ajuste.`
      : `¡Hola! En ${bizName} manejamos cotización según alcance de ${deliverable}. Cuéntame 1 detalle breve de lo que necesitas y te paso opciones transparentes de precio hoy mismo.`;
  } else if (intent === "booking_request") {
    replyDraft = `¡Claro! Para reservar tu espacio en ${bizName}${priceStr ? ` (servicio desde ${priceStr})` : ""}, dime qué día y franja horaria prefieres y confirmamos.`;
    nextTool = "appointments_guard_no_shows";
  } else if (intent === "objection_or_doubt") {
    replyDraft = `Entiendo perfectamente tu duda. En ${bizName} trabajamos con alcance y condiciones claras por escrito antes de cobrar; ¿qué punto específico quieres revisar?`;
    nextTool = "sales_diagnose_closing";
  } else {
    replyDraft = `¡Hola! Gracias por escribir a ${bizName}. Cuéntame brevemente qué necesitas resolver con ${deliverable} para ayudarte rápido.`;
  }

  return {
    status: "processed",
    contact_token: token,
    lead_id: intake.lead.id,
    deduplicated: intake.deduplicated,
    detected_intent: intent,
    sanitized_message: sanitized,
    sla_target_minutes: slaMins,
    sla_alert: intake.deduplicated
      ? `Mensaje de contacto existente (${token}); revisar contexto en CRM antes de responder.`
      : `Responder en <= ${slaMins} min para proteger conversión Speed-to-Lead (MC-97).`,
    truthful_reply_draft: replyDraft,
    recommended_next_mcp_tool: nextTool,
  };
}

export interface AppointmentCheckItem {
  appointment_id: string;
  contact_token: string;
  hours_until_appointment: number;
  deposit_confirmed: boolean;
  last_reply_hours_ago: number | null;
  risk_level: "high" | "medium" | "low";
  recommended_actions: string[];
  whatsapp_confirmation_24h: string;
  whatsapp_reminder_2h: string;
}

export interface AppointmentNoShowGuardResult {
  business_id: string;
  total_evaluated: number;
  high_risk_count: number;
  appointments: AppointmentCheckItem[];
  post_delivery_gbp_review_template: string | null;
}

/**
 * Evaluates no-show risk across scheduled appointments and generates 24h/2h WhatsApp micro-commitment
 * reminders plus compliant post-delivery GBP review prompts (Lote 08).
 */
export function guardAppointmentNoShows(
  store: MarketingStore,
  input: {
    workspaceId: string;
    businessId: string;
    appointments: Array<{
      appointmentId: string;
      contactRef: string;
      hoursUntilAppointment: number;
      depositConfirmed?: boolean;
      lastReplyHoursAgo?: number | null;
    }>;
    googleBusinessProfileReviewUrl?: string | null;
  }
): AppointmentNoShowGuardResult {
  const biz = store.getEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    input.businessId
  );
  const bizName = biz?.name ?? input.businessId;

  const checked: AppointmentCheckItem[] = input.appointments.map((apt) => {
    const deposit = Boolean(apt.depositConfirmed);
    const silentHours = apt.lastReplyHoursAgo ?? null;
    const isHigh =
      (!deposit && apt.hoursUntilAppointment >= 24) ||
      (silentHours !== null && silentHours >= 48);
    const isMedium = !isHigh && !deposit;
    const riskLevel: AppointmentCheckItem["risk_level"] = isHigh
      ? "high"
      : isMedium
      ? "medium"
      : "low";

    const actions: string[] = [];
    if (!deposit) {
      actions.push("Solicitar confirmación explícita por WhatsApp o depósito simbólico reembolsable.");
    }
    if (apt.hoursUntilAppointment <= 24) {
      actions.push("Enviar recordatorio 24h con botón de reprogramar en 1 respuesta.");
    }
    if (apt.hoursUntilAppointment <= 4) {
      actions.push("Enviar ubicación exacta y recordatorio 2h antes.");
    }
    if (actions.length === 0) {
      actions.push("Cita protegida con señal de confirmación activa.");
    }

    return {
      appointment_id: apt.appointmentId,
      contact_token: contactToken(input.businessId, apt.contactRef),
      hours_until_appointment: apt.hoursUntilAppointment,
      deposit_confirmed: deposit,
      last_reply_hours_ago: silentHours,
      risk_level: riskLevel,
      recommended_actions: actions,
      whatsapp_confirmation_24h: `Hola, te confirmo tu cita mañana con ${bizName}. ¿Nos confirmas con un "Sí" si mantienes tu horario o prefieres que la movamos sin problema?`,
      whatsapp_reminder_2h: `Hola, en 2 horas te esperamos en ${bizName}. Si surge cualquier imprevisto en camino avísanos por aquí.`,
    };
  });

  const reviewTemplate = input.googleBusinessProfileReviewUrl?.trim()
    ? `Hola, nos alegra haberte atendido en ${bizName}. Si tu experiencia fue positiva, nos ayudaría mucho una reseña honesta de 20 segundos aquí: ${input.googleBusinessProfileReviewUrl.trim()}`
    : null;

  return {
    business_id: input.businessId,
    total_evaluated: checked.length,
    high_risk_count: checked.filter((c) => c.risk_level === "high").length,
    appointments: checked,
    post_delivery_gbp_review_template: reviewTemplate,
  };
}
