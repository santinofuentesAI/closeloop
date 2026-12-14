import crypto from "node:crypto";
import { Lead, Sale } from "../../contracts/index.js";
import { sanitizeUntrustedText } from "../apify/research.js";
import { AgentCrm } from "../../crm/agent-crm.js";
import { contactToken } from "../../crm/contact-token.js";
import { MarketingStore } from "../../workflows/store.js";

/**
 * Verifies Stripe webhook signatures (`t=<ts>,v1=<hex>`) via HMAC-SHA256 + timingSafeEqual.
 */
export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string,
  webhookSecret: string,
  toleranceSeconds = 300,
  nowEpochSeconds = Math.floor(Date.now() / 1000)
): boolean {
  if (!webhookSecret.trim() || !signatureHeader.trim()) return false;
  const parts = Object.fromEntries(
    signatureHeader
      .split(",")
      .map((kv) => kv.trim().split("=") as [string, string])
      .filter(([k, v]) => Boolean(k && v))
  );
  const ts = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isFinite(ts) || !v1) return false;
  if (Math.abs(nowEpochSeconds - ts) > toleranceSeconds) return false;

  const expectedHex = crypto
    .createHmac("sha256", webhookSecret)
    .update(`${ts}.${rawBody}`, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  let actualBuf: Buffer;
  try {
    actualBuf = Buffer.from(v1, "hex");
  } catch {
    return false;
  }
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export interface StripeWebhookInput {
  workspaceId: string;
  businessId: string;
  rawBody: string;
  signatureHeader?: string | null;
  webhookSecret?: string | null;
  leadId?: string | null;
}

export interface StripeWebhookResult {
  status:
    | "sale_recorded"
    | "payment_recovery_staged"
    | "ignored_event"
    | "invalid_signature"
    | "invalid_payload";
  reason: string;
  event_type: string | null;
  sale: Sale | null;
  recovery_whatsapp_draft: string | null;
  capi_purchase_ready_payload: Record<string, unknown> | null;
}

/**
 * Processes real Stripe webhook JSON (`checkout.session.completed`, `invoice.paid`,
 * `invoice.payment_failed`), verifying signature when secret is provided, recording verified O26_Sale
 * idempotently, and staging 1-click WhatsApp payment recovery on failed renewals.
 */
export function processStripeWebhookEvent(
  store: MarketingStore,
  input: StripeWebhookInput
): StripeWebhookResult {
  const secret = (input.webhookSecret ?? process.env.STRIPE_WEBHOOK_SECRET ?? "").trim();
  if (secret) {
    const valid = verifyStripeWebhookSignature(
      input.rawBody,
      input.signatureHeader ?? "",
      secret
    );
    if (!valid) {
      return {
        status: "invalid_signature",
        reason: "Firma Stripe-Signature inválida o expirada.",
        event_type: null,
        sale: null,
        recovery_whatsapp_draft: null,
        capi_purchase_ready_payload: null,
      };
    }
  }

  let parsed: {
    id?: string;
    type?: string;
    data?: { object?: Record<string, unknown> };
  };
  try {
    parsed = JSON.parse(input.rawBody) as typeof parsed;
  } catch {
    return {
      status: "invalid_payload",
      reason: "JSON inválido en payload de Stripe webhook.",
      event_type: null,
      sale: null,
      recovery_whatsapp_draft: null,
      capi_purchase_ready_payload: null,
    };
  }

  const eventType = parsed.type ?? "";
  const obj = parsed.data?.object ?? {};
  const externalKey = String(obj.id ?? parsed.id ?? "");
  const currency = String(obj.currency ?? "usd").toUpperCase();
  const crm = new AgentCrm(store);

  if (eventType === "checkout.session.completed" || eventType === "invoice.paid") {
    const amountMinor = Number(obj.amount_total ?? obj.amount_paid ?? 0);
    if (!externalKey || !Number.isInteger(amountMinor) || amountMinor <= 0) {
      return {
        status: "invalid_payload",
        reason: "El evento pagado no trae id o monto entero positivo en minor units.",
        event_type: eventType,
        sale: null,
        recovery_whatsapp_draft: null,
        capi_purchase_ready_payload: null,
      };
    }

    const emailRaw = String(
      (obj.customer_details as { email?: string } | undefined)?.email ??
        obj.customer_email ??
        ""
    ).trim();
    const metadata = (obj.metadata as Record<string, unknown> | undefined) ?? {};
    let leadId = input.leadId?.trim() || (typeof metadata.lead_id === "string" ? metadata.lead_id : "");

    if (!leadId) {
      const token = contactToken(
        input.businessId,
        emailRaw || `stripe_customer_${externalKey}`
      );
      const { lead } = crm.intakeLead({
        workspaceId: input.workspaceId,
        businessId: input.businessId,
        actor: "webhook:stripe",
        providerLeadId: externalKey,
        contactReference: token,
        sourceIds: ["stripe_checkout"],
        campaignIds: [],
        consentBasis: "stripe_checkout_customer",
        idempotencyKey: `stripe_lead_${externalKey}`,
      });
      leadId = lead.id;
    } else {
      const existingLead = store.getEntity<Lead>(
        input.workspaceId,
        input.businessId,
        "O24_Lead",
        leadId
      );
      if (existingLead && existingLead.qualification_status !== "won") {
        crm.transitionLeadStatus({
          workspaceId: input.workspaceId,
          businessId: input.businessId,
          leadId: existingLead.id,
          newStatus: "won",
          actor: "webhook:stripe",
          evidenceReference: externalKey,
          idempotencyKey: `stripe_won_${externalKey}`,
        });
      }
    }

    const sale = crm.recordVerifiedSale({
      workspaceId: input.workspaceId,
      businessId: input.businessId,
      actor: "webhook:stripe",
      leadIds: [leadId],
      externalSaleKey: externalKey,
      newCustomerStatus: "unknown",
      confirmationBasis: "payment_gateway_receipt",
      netRevenue: { amount_minor: amountMinor, currency, scale: 2 },
      variableCost: null,
      refunds: { amount_minor: 0, currency, scale: 2 },
      attributionRecords: [{ method: "stripe_webhook", event_id: parsed.id ?? externalKey }],
    });

    const hashedEmail = emailRaw
      ? crypto.createHash("sha256").update(emailRaw.toLowerCase()).digest("hex")
      : null;

    return {
      status: "sale_recorded",
      reason: "Pago Stripe verificado registrado como O26_Sale idempotente.",
      event_type: eventType,
      sale,
      recovery_whatsapp_draft: null,
      capi_purchase_ready_payload: {
        event_name: "Purchase",
        event_id: externalKey,
        action_source: "website",
        currency,
        value: Number((amountMinor / 100).toFixed(2)),
        user_data: hashedEmail ? { em: [hashedEmail] } : {},
      },
    };
  }

  if (eventType === "invoice.payment_failed") {
    const amountDue = Number(obj.amount_due ?? 0);
    const hostedUrl = typeof obj.hosted_invoice_url === "string" ? obj.hosted_invoice_url : null;
    const formattedAmount =
      Number.isFinite(amountDue) && amountDue > 0
        ? `${currency} ${(amountDue / 100).toFixed(2)}`
        : "tu factura";

    const recoveryDraft =
      `Hola, notamos que falló el cargo automático de ${formattedAmount} (referencia ${externalKey || "pendiente"}). ` +
      (hostedUrl
        ? `Para que no se interrumpa tu servicio puedes actualizar tu método de pago en 1 clic aquí: ${hostedUrl}`
        : `Avísanos si prefieres completar el pago por enlace o transferencia sin recargos.`);

    return {
      status: "payment_recovery_staged",
      reason: "Pago fallido detectado; borrador de recuperación empática preparado sin spam.",
      event_type: eventType,
      sale: null,
      recovery_whatsapp_draft: recoveryDraft,
      capi_purchase_ready_payload: null,
    };
  }

  return {
    status: "ignored_event",
    reason: `Evento Stripe '${eventType || "unknown"}' sin acción requerida.`,
    event_type: eventType || null,
    sale: null,
    recovery_whatsapp_draft: null,
    capi_purchase_ready_payload: null,
  };
}

export interface MultimodalReceiptParseInput {
  modality: "voice_note_transcript" | "receipt_ocr_text";
  rawText: string;
  expectedCurrency?: string;
  ocrConfidence?: number | null;
}

export interface MultimodalReceiptParseResult {
  status: "parsed_ready" | "needs_human_confirmation" | "missing_amount_or_ref";
  modality: MultimodalReceiptParseInput["modality"];
  sanitized_text: string;
  extracted_reference_ids: string[];
  extracted_amounts_minor: number[];
  currency_detected: string | null;
  suggested_amount_minor: number | null;
  suggested_reference_id: string | null;
  requires_human_confirmation: boolean;
  missing_reason: string;
}

/**
 * Extracts explicit payment references and monetary amounts from voice note transcripts
 * or receipt OCR text strictly without guessing ambiguous amounts (G02, G04, G12, AT18).
 */
export function parseMultimodalReceiptOrVoiceNote(
  input: MultimodalReceiptParseInput
): MultimodalReceiptParseResult {
  const sanitized = sanitizeUntrustedText(input.rawText);
  const text = input.rawText.replace(/\r/g, " ");

  // Extract explicit reference codes (e.g. SINPE-99281, Comprobante #123456, Ref: ABC12345)
  const refMatches = [
    ...text.matchAll(
      /\b(?:comprobante|referencia|ref|sinpe|spei|yappy|factura|transacci[oó]n)[\s:#.-]+((?=[A-Z0-9-]*\d)[A-Z0-9-]{4,24})/gi
    ),
  ]
    .map((m) => m[1]?.trim() ?? "")
    .filter(Boolean);
  const refs = [...new Set(refMatches)];

  // Extract explicit currency + numeric values (e.g., CRC 50,000.00 / $120.50 / ₡25.000)
  const currencyMatch = text.match(/\b(CRC|USD|MXN|ARS|PAB|COP|CLP|EUR)\b|([₡$€])/i);
  const currencyDetected = currencyMatch
    ? currencyMatch[1]
      ? currencyMatch[1].toUpperCase()
      : currencyMatch[2] === "₡"
      ? "CRC"
      : currencyMatch[2] === "€"
      ? "EUR"
      : input.expectedCurrency ?? "USD"
    : input.expectedCurrency ?? null;

  const amountMinorSet = new Set<number>();
  for (const m of text.matchAll(/(?:CRC|USD|MXN|ARS|COP|CLP|EUR|[₡$€])\s*([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{1,2})?|[0-9]+(?:[.,][0-9]{1,2})?)/gi)) {
    const rawNum = m[1] ?? "";
    const normalized = rawNum.includes(".") && rawNum.includes(",")
      ? rawNum.lastIndexOf(".") > rawNum.lastIndexOf(",")
        ? rawNum.replace(/,/g, "")
        : rawNum.replace(/\./g, "").replace(",", ".")
      : rawNum.replace(/,/g, "");
    const num = Number.parseFloat(normalized);
    if (Number.isFinite(num) && num > 0) {
      amountMinorSet.add(Math.round(num * 100));
    }
  }
  const amounts = [...amountMinorSet];
  const confidence = input.ocrConfidence ?? null;
  const lowConfidence = confidence !== null && confidence < 0.85;
  const ambiguousAmounts = amounts.length !== 1;
  const missingRef = refs.length === 0;

  const needsConfirm = lowConfidence || ambiguousAmounts || missingRef;

  return {
    status:
      amounts.length === 0 && refs.length === 0
        ? "missing_amount_or_ref"
        : needsConfirm
        ? "needs_human_confirmation"
        : "parsed_ready",
    modality: input.modality,
    sanitized_text: sanitized,
    extracted_reference_ids: refs,
    extracted_amounts_minor: amounts,
    currency_detected: currencyDetected,
    suggested_amount_minor: amounts.length === 1 ? (amounts[0] ?? null) : null,
    suggested_reference_id: refs[0] ?? null,
    requires_human_confirmation: needsConfirm,
    missing_reason: needsConfirm
      ? [
          lowConfidence ? `ocrConfidence (${confidence}) < 0.85` : "",
          amounts.length === 0 ? "monto_no_encontrado" : "",
          amounts.length > 1 ? "multiples_montos_encontrados_elige_uno" : "",
          missingRef ? "falta_numero_comprobante_o_referencia" : "",
        ]
          .filter(Boolean)
          .join("; ")
      : "",
  };
}
