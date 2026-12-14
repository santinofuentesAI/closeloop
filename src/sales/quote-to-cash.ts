import crypto from "node:crypto";
import {
  Business,
  KnowledgeSource,
  Lead,
  Offer,
  Sale,
  SourceFragment,
  nowUtc,
} from "../contracts/index.js";
import { AgentCrm } from "../crm/agent-crm.js";
import { contactToken } from "../crm/contact-token.js";
import {
  COUNTRY_MARKET_SOURCES,
  SupportedCountryCode,
} from "../market/country-intelligence.js";
import { MarketingStore } from "../workflows/store.js";

export interface LocalPaymentRailSpec {
  country_code: SupportedCountryCode;
  primary_instant_rail: string;
  installment_or_card_rail: string;
  tax_document_note: string;
  settlement_steps: string[];
}

export const LOCAL_PAYMENT_RAILS: Record<SupportedCountryCode, LocalPaymentRailSpec> = {
  CR: {
    country_code: "CR",
    primary_instant_rail: "SINPE Móvil / Transferencia IBAN CRC/USD",
    installment_or_card_rail: "Tasa Cero / Mini Cuotas / Link de pago tarjeta",
    tax_document_note: "Emitir Comprobante / Factura Electrónica (TRIBU-CR / Tico Factura o proveedor).",
    settlement_steps: [
      "Enviar número SINPE o cuenta IBAN dentro de la misma cotización.",
      "Pedir comprobante con número de referencia antes de agendar o despachar.",
    ],
  },
  MX: {
    country_code: "MX",
    primary_instant_rail: "SPEI / CoDi",
    installment_or_card_rail: "Meses Sin Intereses (MSI) / Link Stripe o Conekta",
    tax_document_note: "Solicitar Constancia / Uso de CFDI 4.0 solo al confirmar pago.",
    settlement_steps: [
      "Incluir CLABE SPEI de 18 dígitos o link de pago con MSI en la propuesta.",
      "Registrar referencia de rastreo Banxico/Stripe en `crm_record_sale`.",
    ],
  },
  AR: {
    country_code: "AR",
    primary_instant_rail: "Transferencia inmediata Alias / CVU / QR interoperable",
    installment_or_card_rail: "Cuotas sin interés / Link Mercado Pago",
    tax_document_note: "Emitir Factura Electrónica ARCA según condición frente al IVA/Monotributo.",
    settlement_steps: [
      "Mostrar precio neto y condiciones de pago al contado vs cuotas sin ambigüedad.",
      "Confirmar acreditación en cuenta antes de pasar estado a `'won'`.",
    ],
  },
  PA: {
    country_code: "PA",
    primary_instant_rail: "Yappy / ACH directo",
    installment_or_card_rail: "Tarjeta de crédito / Link de pago",
    tax_document_note: "Emitir Factura Electrónica de Panamá (SFEP / DGI).",
    settlement_steps: [
      "Permitir pago rápido por Yappy desde el mensaje de aceptación.",
      "Guardar referencia de transacción verificable en el registro `O26_Sale`.",
    ],
  },
  CO: {
    country_code: "CO",
    primary_instant_rail: "PSE / Nequi / Daviplata / Bre-B",
    installment_or_card_rail: "Tarjeta / Wompi / PayU / Bold",
    tax_document_note: "Emitir Factura Electrónica de Venta DIAN al confirmar pago.",
    settlement_steps: [
      "Integrar link PSE/Nequi junto a los 3 paquetes Good-Better-Best.",
      "Conciliar CUS/referencia antes de registrar venta confirmada.",
    ],
  },
  CL: {
    country_code: "CL",
    primary_instant_rail: "Transferencia electrónica / Khipu",
    installment_or_card_rail: "Webpay Plus / Cuotas sin interés",
    tax_document_note: "Emitir Boleta o Factura Electrónica SII tras confirmar pago.",
    settlement_steps: [
      "Mostrar monto con IVA claro en la propuesta para evitar fricción de última hora.",
      "Registrar código de autorización Webpay/banco al cerrar.",
    ],
  },
  ES: {
    country_code: "ES",
    primary_instant_rail: "Bizum / Transferencia SEPA inmediata",
    installment_or_card_rail: "Tarjeta / Stripe / Klarna",
    tax_document_note: "Cumplir requisitos de facturación verificable AEAT / Verifactu.",
    settlement_steps: [
      "Ofrecer Bizum o link Stripe con confirmación automática.",
      "Emitir factura numerada verificable tras el cobro.",
    ],
  },
  US: {
    country_code: "US",
    primary_instant_rail: "ACH / Zelle / Instant Bank Transfer",
    installment_or_card_rail: "Credit Card / Stripe Payment Link / Apple Pay",
    tax_document_note: "Apply applicable state sales tax & issue settled payment receipt.",
    settlement_steps: [
      "Include clickable ACH/Card checkout inside the proposal acceptance view.",
      "Record `payment_gateway_receipt` reference immediately upon settlement.",
    ],
  },
};

export interface QuoteTierOption {
  tier_key: "good_entry" | "better_recommended" | "best_premium";
  label: string;
  deliverable_summary: string;
  unit_price_minor: number;
  estimated_variable_cost_minor: number | null;
  projected_margin_minor: number | null;
  included_items: string[];
}

export interface BuildInteractiveQuoteInput {
  workspaceId: string;
  businessId: string;
  actor?: string;
  leadId?: string | null;
  recipientLabel?: string | null;
  countryCode?: SupportedCountryCode | null;
  currency?: string | null;
  offerTitle?: string | null;
  basePriceMinor?: number | null;
  variableCostMinor?: number | null;
  validDays?: number;
  optionalUpsellLabel?: string | null;
  optionalUpsellMinor?: number | null;
  paymentLinkUrl?: string | null;
  customQuoteKey?: string | null;
}

export interface PersistedQuoteRecord {
  external_quote_key: string;
  business_id: string;
  lead_id: string | null;
  currency: string;
  status: "sent" | "collected" | "expired";
  recommended_tier_minor: number;
  variable_cost_minor: number | null;
  created_at: string;
  expires_at: string;
  offer_title: string;
}

export interface InteractiveQuoteResult {
  status: "ready" | "missing_price" | "invalid_input";
  missing_reason: string;
  external_quote_key: string;
  business_id: string;
  currency: string;
  country_code: SupportedCountryCode;
  valid_until_utc: string;
  tiers: QuoteTierOption[];
  optional_upsell: { label: string; price_minor: number } | null;
  payment_rail_guide: LocalPaymentRailSpec;
  whatsapp_ready_message: string;
  interactive_quote_html: string;
  persisted_source_id: string | null;
  reused_existing_quote: boolean;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMoney(minor: number, currency: string): string {
  const major = (minor / 100).toFixed(2);
  return `${currency} ${major}`;
}

function addDaysUtc(days: number): string {
  const d = new Date(Date.now() + days * 86_400_000);
  return d.toISOString();
}

/**
 * Generates an interactive 3-tier Good-Better-Best proposal with local LATAM/US/ES payment rails,
 * ready-to-send WhatsApp copy, clean HTML proposal preview, and idempotent persistence in SQLite
 * without ever inventing pricing when missing (G01, G04).
 */
export function buildInteractiveQuote(
  store: MarketingStore,
  input: BuildInteractiveQuoteInput
): InteractiveQuoteResult {
  const actor = input.actor ?? "agent:quote_to_cash";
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

  const rawCountry =
    input.countryCode ??
    (biz?.country && biz.country in COUNTRY_MARKET_SOURCES
      ? (biz.country as SupportedCountryCode)
      : "CR");
  const countryCode: SupportedCountryCode =
    rawCountry in COUNTRY_MARKET_SOURCES ? rawCountry : "CR";

  const currency =
    input.currency?.trim() ||
    primaryOffer?.price_basis?.currency ||
    biz?.reporting_currency ||
    COUNTRY_MARKET_SOURCES[countryCode].currency;

  const basePriceMinor =
    input.basePriceMinor !== undefined && input.basePriceMinor !== null
      ? Math.round(input.basePriceMinor)
      : primaryOffer?.price_basis?.amount_minor ?? null;

  const variableCostMinor =
    input.variableCostMinor !== undefined && input.variableCostMinor !== null
      ? Math.round(input.variableCostMinor)
      : primaryOffer?.variable_cost_basis?.amount_minor ?? null;

  const offerTitle =
    input.offerTitle?.trim() ||
    primaryOffer?.deliverable ||
    biz?.name ||
    "Servicio principal";

  const validDays = Math.max(1, Math.min(90, Math.round(input.validDays ?? 7)));
  const validUntilUtc = addDaysUtc(validDays);
  const quoteKey =
    input.customQuoteKey?.trim() ||
    `qt_${input.businessId}_${crypto.createHash("sha256").update(`${offerTitle}:${basePriceMinor ?? "none"}:${input.leadId ?? "anon"}`).digest("hex").slice(0, 10)}`;

  if (basePriceMinor === null || basePriceMinor <= 0) {
    return {
      status: "missing_price",
      missing_reason:
        "No hay precio neto registrado en O03_Offer ni en basePriceMinor: Zokral no inventa precios en cotizaciones (G04).",
      external_quote_key: quoteKey,
      business_id: input.businessId,
      currency,
      country_code: countryCode,
      valid_until_utc: validUntilUtc,
      tiers: [],
      optional_upsell: null,
      payment_rail_guide: LOCAL_PAYMENT_RAILS[countryCode],
      whatsapp_ready_message: "",
      interactive_quote_html: "",
      persisted_source_id: null,
      reused_existing_quote: false,
    };
  }

  const goodPrice = Math.round(basePriceMinor * 0.75);
  const betterPrice = basePriceMinor;
  const bestPrice = Math.round(basePriceMinor * 1.45);
  const marginOf = (p: number) =>
    variableCostMinor !== null ? p - variableCostMinor : null;

  const tiers: QuoteTierOption[] = [
    {
      tier_key: "good_entry",
      label: "Esencial",
      deliverable_summary: `${offerTitle} — alcance base claro`,
      unit_price_minor: goodPrice,
      estimated_variable_cost_minor: variableCostMinor,
      projected_margin_minor: marginOf(goodPrice),
      included_items: [
        "Entregable base definido por escrito",
        "Tiempo estándar de ejecución",
        "Comprobante de pago oficial",
      ],
    },
    {
      tier_key: "better_recommended",
      label: "Recomendado",
      deliverable_summary: `${offerTitle} — solución completa y seguimiento`,
      unit_price_minor: betterPrice,
      estimated_variable_cost_minor: variableCostMinor,
      projected_margin_minor: marginOf(betterPrice),
      included_items: [
        "Todo lo incluido en Esencial",
        "Revisión o ajuste de seguimiento incluido",
        "Prioridad en agenda de entrega",
      ],
    },
    {
      tier_key: "best_premium",
      label: "Llave en Mano (Prioritario)",
      deliverable_summary: `${offerTitle} — entrega acelerada + garantía extendida`,
      unit_price_minor: bestPrice,
      estimated_variable_cost_minor: variableCostMinor,
      projected_margin_minor: marginOf(bestPrice),
      included_items: [
        "Todo lo incluido en Recomendado",
        "Entrega prioritaria en menor plazo",
        "Soporte post-entrega y revisión adicional",
      ],
    },
  ];

  const upsell =
    input.optionalUpsellLabel?.trim() &&
    typeof input.optionalUpsellMinor === "number" &&
    input.optionalUpsellMinor > 0
      ? {
          label: input.optionalUpsellLabel.trim(),
          price_minor: Math.round(input.optionalUpsellMinor),
        }
      : null;

  const railGuide = LOCAL_PAYMENT_RAILS[countryCode];
  const businessLabel = biz?.name ?? input.businessId;
  const payUrlLine = input.paymentLinkUrl?.trim()
    ? `\nEnlace de pago directo: ${input.paymentLinkUrl.trim()}`
    : "";

  const recipientPrefix = input.recipientLabel?.trim()
    ? `Hola ${input.recipientLabel.trim()}, `
    : "Hola, ";

  const whatsappMessage = [
    `${recipientPrefix}te comparto la propuesta clara de ${businessLabel} para ${offerTitle} (código ${quoteKey}, válida por ${validDays} días):`,
    ``,
    `1) Esencial: ${formatMoney(goodPrice, currency)}`,
    `2) Recomendado: ${formatMoney(betterPrice, currency)}`,
    `3) Llave en Mano: ${formatMoney(bestPrice, currency)}`,
    ...(upsell ? [`+ Extra opcional (${upsell.label}): ${formatMoney(upsell.price_minor, currency)}`] : []),
    ``,
    `Formas de pago en ${COUNTRY_MARKET_SOURCES[countryCode].country_name}: ${railGuide.primary_instant_rail} o ${railGuide.installment_or_card_rail}.${payUrlLine}`,
    `Dime cuál opción prefieres y te envío el comprobante/agenda de inmediato.`,
  ].join("\n");

  const interactiveHtml = [
    `<section class="zokral-quote" data-quote-key="${escapeHtml(quoteKey)}" style="font-family:system-ui,-apple-system,sans-serif;max-width:720px;margin:0 auto;padding:24px;background:#FAF8F5;color:#0F172A;border:1px solid #E2E8F0;border-radius:12px;">`,
    `  <p style="font-size:13px;color:#475569;margin:0 0 6px;">Propuesta ${escapeHtml(quoteKey)} · Válida hasta ${escapeHtml(validUntilUtc.slice(0, 10))}</p>`,
    `  <h1 style="font-size:24px;margin:0 0 8px;">${escapeHtml(businessLabel)} — ${escapeHtml(offerTitle)}</h1>`,
    `  <p style="margin:0 0 20px;color:#334155;">Precios netos transparentes en ${escapeHtml(currency)}. Sin letras pequeñas.</p>`,
    `  <div style="display:grid;gap:12px;">`,
    ...tiers.map(
      (t) =>
        `    <article style="background:#FFFFFF;border:${t.tier_key === "better_recommended" ? "2px solid #0F766E" : "1px solid #CBD5E1"};border-radius:8px;padding:16px;">` +
        `<h2 style="margin:0 0 4px;font-size:18px;">${escapeHtml(t.label)} — ${escapeHtml(formatMoney(t.unit_price_minor, currency))}</h2>` +
        `<p style="margin:0 0 8px;color:#475569;">${escapeHtml(t.deliverable_summary)}</p>` +
        `<ul style="margin:0;padding-left:18px;">${t.included_items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul></article>`
    ),
    `  </div>`,
    `  <footer style="margin-top:16px;font-size:14px;color:#334155;">Pago: ${escapeHtml(railGuide.primary_instant_rail)} / ${escapeHtml(railGuide.installment_or_card_rail)}. ${escapeHtml(railGuide.tax_document_note)}</footer>`,
    `</section>`,
  ].join("\n");

  const record: PersistedQuoteRecord = {
    external_quote_key: quoteKey,
    business_id: input.businessId,
    lead_id: input.leadId ?? null,
    currency,
    status: "sent",
    recommended_tier_minor: betterPrice,
    variable_cost_minor: variableCostMinor,
    created_at: nowUtc(),
    expires_at: validUntilUtc,
    offer_title: offerTitle,
  };

  const hash = `sha256:${crypto.createHash("sha256").update(JSON.stringify({ key: quoteKey, biz: input.businessId })).digest("hex")}`;
  const existing = store.findKnowledgeSourceByHash(
    input.workspaceId,
    input.businessId,
    hash
  );
  if (existing) {
    return {
      status: "ready",
      missing_reason: "",
      external_quote_key: quoteKey,
      business_id: input.businessId,
      currency,
      country_code: countryCode,
      valid_until_utc: validUntilUtc,
      tiers,
      optional_upsell: upsell,
      payment_rail_guide: railGuide,
      whatsapp_ready_message: whatsappMessage,
      interactive_quote_html: interactiveHtml,
      persisted_source_id: typeof existing.id === "string" ? existing.id : String(existing.id),
      reused_existing_quote: true,
    };
  }

  const ts = nowUtc();
  const src = store.saveEntity<KnowledgeSource>(
    input.workspaceId,
    input.businessId,
    "O07_KnowledgeSource",
    {
      id: `src_${crypto.randomUUID().slice(0, 12)}`,
      workspace_id: input.workspaceId,
      schema_version: "1.0",
      created_at: ts,
      updated_at: ts,
      created_by: actor,
      business_id: input.businessId,
      scope: "business_private",
      kind: "interactive_quote_proposal",
      title: `Quote ${quoteKey}: ${offerTitle}`,
      author: actor,
      original_uri: `zokral://quote/${input.businessId}/${quoteKey}`,
      received_at: ts,
      published_at: null,
      content_hash: hash,
      language: "es",
      access_status: "accessible",
      usage_scope: "business_quote_to_cash",
      raw_asset_id: null,
    }
  );

  store.saveEntity<SourceFragment>(
    input.workspaceId,
    input.businessId,
    "O08_SourceFragment",
    {
      id: `frag_${crypto.randomUUID().slice(0, 12)}`,
      workspace_id: input.workspaceId,
      schema_version: "1.0",
      created_at: ts,
      updated_at: ts,
      created_by: actor,
      business_id: input.businessId,
      source_id: src.id,
      locator: quoteKey,
      original_text_or_asset: JSON.stringify(record),
      extraction_method: "zokral_quote_to_cash",
      modality: "web_summary",
      coverage: "good_better_best_minor_units",
      limitations: ["quote_requires_verifiable_payment_receipt_to_record_sale_O26"],
    }
  );

  return {
    status: "ready",
    missing_reason: "",
    external_quote_key: quoteKey,
    business_id: input.businessId,
    currency,
    country_code: countryCode,
    valid_until_utc: validUntilUtc,
    tiers,
    optional_upsell: upsell,
    payment_rail_guide: railGuide,
    whatsapp_ready_message: whatsappMessage,
    interactive_quote_html: interactiveHtml,
    persisted_source_id: src.id,
    reused_existing_quote: false,
  };
}

export interface CollectVerifiedQuoteInput {
  workspaceId: string;
  businessId: string;
  actor?: string;
  leadId: string;
  externalSaleKey: string;
  quoteKey?: string | null;
  confirmationBasis: Sale["confirmation_basis"];
  netRevenueMinor: number;
  variableCostMinor?: number | null;
  currency: string;
  newCustomerStatus?: Sale["new_customer_status"];
  idempotencyKey?: string;
}

export interface CollectVerifiedQuoteResult {
  status: "collected" | "rejected_unverified";
  reason: string;
  sale: Sale | null;
  lead_transitioned_to_won: boolean;
  net_contribution_before_acquisition_minor: number | null;
}

/**
 * Converts an accepted quote into a verified O26_Sale and marks the linked O24_Lead as 'won',
 * strictly blocking synthetic or verbal-only confirmations (AT18, O26, G01).
 */
export function collectVerifiedQuotePayment(
  store: MarketingStore,
  input: CollectVerifiedQuoteInput
): CollectVerifiedQuoteResult {
  const actor = input.actor ?? "agent:quote_to_cash";
  if (input.confirmationBasis === "synthetic_test_sale") {
    return {
      status: "rejected_unverified",
      reason:
        "synthetic_test_sale no cuenta como cobro real; exige factura, SINPE/transferencia o pasarela confirmada (AT18).",
      sale: null,
      lead_transitioned_to_won: false,
      net_contribution_before_acquisition_minor: null,
    };
  }
  if (!Number.isInteger(input.netRevenueMinor) || input.netRevenueMinor <= 0) {
    return {
      status: "rejected_unverified",
      reason: "netRevenueMinor debe ser entero positivo en minor units.",
      sale: null,
      lead_transitioned_to_won: false,
      net_contribution_before_acquisition_minor: null,
    };
  }

  const crm = new AgentCrm(store);
  const lead = store.getEntity<Lead>(
    input.workspaceId,
    input.businessId,
    "O24_Lead",
    input.leadId
  );

  let leadTransitioned = false;
  if (lead && lead.qualification_status !== "won") {
    crm.transitionLeadStatus({
      workspaceId: input.workspaceId,
      businessId: input.businessId,
      leadId: lead.id,
      newStatus: "won",
      actor,
      evidenceReference: input.externalSaleKey,
      idempotencyKey: input.idempotencyKey ?? `collect_${input.externalSaleKey}`,
      qualificationNotes: input.quoteKey ? { quote_key: input.quoteKey } : undefined,
    });
    leadTransitioned = true;
  }

  const sale = crm.recordVerifiedSale({
    workspaceId: input.workspaceId,
    businessId: input.businessId,
    actor,
    leadIds: [input.leadId],
    externalSaleKey: input.externalSaleKey,
    newCustomerStatus: input.newCustomerStatus ?? "new",
    confirmationBasis: input.confirmationBasis,
    netRevenue: {
      amount_minor: input.netRevenueMinor,
      currency: input.currency,
      scale: 2,
    },
    variableCost:
      typeof input.variableCostMinor === "number"
        ? {
            amount_minor: Math.round(input.variableCostMinor),
            currency: input.currency,
            scale: 2,
          }
        : null,
    refunds: { amount_minor: 0, currency: input.currency, scale: 2 },
    attributionRecords: input.quoteKey ? [{ method: "interactive_quote", quote_key: input.quoteKey }] : [],
  });

  return {
    status: "collected",
    reason: "Cobro verificado registrado en O26_Sale.",
    sale,
    lead_transitioned_to_won: leadTransitioned,
    net_contribution_before_acquisition_minor:
      sale.variable_cost !== null
        ? sale.net_revenue.amount_minor - sale.variable_cost.amount_minor
        : null,
  };
}

export interface ReceivableFollowUpItem {
  item_kind: "quoted_lead_uncollected" | "sent_quote_uncollected";
  reference_id: string;
  contact_token: string | null;
  hours_waiting: number;
  estimated_amount_minor: number | null;
  currency: string;
  recommended_stage: "gentle_24h" | "value_and_pay_link_72h" | "graceful_close_7d";
  whatsapp_nudge_template: string;
}

export interface ReceivablesAuditResult {
  business_id: string;
  currency: string;
  uncollected_count: number;
  known_cash_at_risk_minor: number | null;
  missing_reason: string;
  items: ReceivableFollowUpItem[];
}

/**
 * Audits open quotes and 'quoted' leads without verified O26_Sale records, computing
 * cash-at-risk without inventing missing prices and issuing non-manipulative collection nudges.
 */
export function auditReceivablesAndCollections(
  store: MarketingStore,
  input: {
    workspaceId: string;
    businessId: string;
    nowIso?: string;
    staleHoursThreshold?: number;
  }
): ReceivablesAuditResult {
  const nowMs = Date.parse(input.nowIso ?? nowUtc());
  const thresholdHours = input.staleHoursThreshold ?? 24;

  const biz = store.getEntity<Business>(
    input.workspaceId,
    input.businessId,
    "O01_Business",
    input.businessId
  );
  const offers = store.listEntities<Offer>(input.workspaceId, input.businessId, "O03_Offer");
  const offerPrice = offers[0]?.price_basis?.amount_minor ?? null;
  const currency = offers[0]?.price_basis?.currency ?? biz?.reporting_currency ?? "USD";

  const leads = store.listEntities<Lead>(input.workspaceId, input.businessId, "O24_Lead");
  const sales = store.listEntities<Sale>(input.workspaceId, input.businessId, "O26_Sale");
  const fragments = store.listEntities<SourceFragment>(
    input.workspaceId,
    input.businessId,
    "O08_SourceFragment"
  );

  const paidLeadIds = new Set(sales.flatMap((s) => s.lead_ids));
  const items: ReceivableFollowUpItem[] = [];

  for (const lead of leads) {
    if (lead.qualification_status !== "quoted" || paidLeadIds.has(lead.id)) continue;
    const hoursWaiting = Math.max(
      0,
      Math.round((nowMs - Date.parse(lead.updated_at)) / 3_600_000)
    );
    if (hoursWaiting < thresholdHours) continue;

    const stage: ReceivableFollowUpItem["recommended_stage"] =
      hoursWaiting >= 168
        ? "graceful_close_7d"
        : hoursWaiting >= 72
        ? "value_and_pay_link_72h"
        : "gentle_24h";

    const nudge =
      stage === "gentle_24h"
        ? "Hola, ¿pudiste revisar la propuesta que te compartí? Si tienes duda sobre cuál opción te conviene más, te ayudo en 2 minutos."
        : stage === "value_and_pay_link_72h"
        ? "Hola, dejo a mano el resumen y enlace de pago por si quieres reservar espacio esta semana sin contratiempos."
        : "Hola, para no saturarte de mensajes cierro por ahora esta cotización. Si prefieres retomarla más adelante, aquí quedo a la orden.";

    items.push({
      item_kind: "quoted_lead_uncollected",
      reference_id: lead.id,
      contact_token: contactToken(lead.business_id, lead.contact_reference),
      hours_waiting: hoursWaiting,
      estimated_amount_minor: offerPrice,
      currency,
      recommended_stage: stage,
      whatsapp_nudge_template: nudge,
    });
  }

  for (const frag of fragments) {
    if (frag.extraction_method !== "zokral_quote_to_cash") continue;
    try {
      const parsed = JSON.parse(frag.original_text_or_asset) as Partial<PersistedQuoteRecord>;
      if (!parsed.external_quote_key || (parsed.lead_id && paidLeadIds.has(parsed.lead_id))) {
        continue;
      }
      if (parsed.lead_id && items.some((i) => i.reference_id === parsed.lead_id)) {
        continue;
      }
      const createdMs = Date.parse(parsed.created_at ?? frag.created_at);
      const hoursWaiting = Math.max(0, Math.round((nowMs - createdMs) / 3_600_000));
      if (hoursWaiting < thresholdHours) continue;
      items.push({
        item_kind: "sent_quote_uncollected",
        reference_id: parsed.external_quote_key,
        contact_token: null,
        hours_waiting: hoursWaiting,
        estimated_amount_minor:
          typeof parsed.recommended_tier_minor === "number"
            ? parsed.recommended_tier_minor
            : offerPrice,
        currency: parsed.currency ?? currency,
        recommended_stage: hoursWaiting >= 168 ? "graceful_close_7d" : "value_and_pay_link_72h",
        whatsapp_nudge_template: `Hola, te recuerdo tu cotización ${parsed.external_quote_key} antes de su fecha límite; avísame con cuál paquete quieres avanzar.`,
      });
    } catch {
      // ignore malformed fragment
    }
  }

  const knownAmounts = items
    .map((i) => i.estimated_amount_minor)
    .filter((v): v is number => typeof v === "number");
  const knownCashAtRisk =
    items.length === 0
      ? 0
      : knownAmounts.length > 0
      ? knownAmounts.reduce((a, b) => a + b, 0)
      : null;

  return {
    business_id: input.businessId,
    currency,
    uncollected_count: items.length,
    known_cash_at_risk_minor: knownCashAtRisk,
    missing_reason:
      items.length > 0 && knownCashAtRisk === null
        ? "Existen cotizaciones pendientes sin precio base en O03_Offer (G04)."
        : "",
    items,
  };
}
