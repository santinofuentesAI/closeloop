import type { Lead, Offer, Sale } from "../contracts/index.js";
import type { MarketingStore } from "../workflows/store.js";

export interface DatabaseReactivationInput {
  workspaceId: string;
  businessId: string;
  nowUnix?: number;
  dormantMinHours?: number;
  ltvCheckinDays?: [number, number];
  referralIncentiveText?: string | null;
  limitPerSegment?: number;
}

export interface ReactivationTouchItem {
  target_type: "dormant_lead" | "cold_quote" | "ltv_followup_and_referral";
  lead_id: string | null;
  sale_id: string | null;
  source: string;
  age_days: number;
  channel_recommendation: "whatsapp" | "sms_or_voice";
  message_template: string;
  idempotency_key: string;
}

export interface DatabaseReactivationResult {
  status: "ready" | "no_offer_warning";
  business_id: string;
  offer_name: string | null;
  summary: {
    dormant_leads_found: number;
    cold_quotes_found: number;
    ltv_post_sale_opportunities: number;
    total_actionable: number;
  };
  sequences: ReactivationTouchItem[];
  anti_spam_guard: string;
}

const CLOSED_STATES = new Set(["won", "lost", "invalid", "duplicate", "disqualified"]);

function formatOfferPrice(offer: Offer | null): string {
  if (!offer?.price_basis) return "";
  const divisor = Math.pow(10, offer.price_basis.scale);
  const amount = offer.price_basis.amount_minor / divisor;
  return ` (${amount.toFixed(0)} ${offer.price_basis.currency})`;
}

/**
 * Mines dormant CRM leads, stalled quotes, and verified O26 post-sale customers (G01 isolated)
 * to recover sunk acquisition pipeline and drive scheduled repeat purchases + referrals.
 */
export function mineDatabaseReactivationAndLtv(
  store: MarketingStore,
  input: DatabaseReactivationInput
): DatabaseReactivationResult {
  const now = input.nowUnix ?? Math.floor(Date.now() / 1000);
  const dormantHours = input.dormantMinHours ?? 72;
  const [ltvMinDays, ltvMaxDays] = input.ltvCheckinDays ?? [7, 60];
  const cap = Math.max(1, Math.min(50, input.limitPerSegment ?? 15));

  const offers = store.listEntities<Offer>(input.workspaceId, input.businessId, "O03_Offer");
  const primaryOffer =
    offers.find((o) => o.approval_status === "approved") ?? offers[0] ?? null;

  const leads = store.listEntities<Lead>(input.workspaceId, input.businessId, "O24_Lead");
  const sales = store.listEntities<Sale>(input.workspaceId, input.businessId, "O26_Sale");

  const items: ReactivationTouchItem[] = [];
  let dormantCount = 0;
  let coldQuotesCount = 0;
  let ltvCount = 0;

  const offerRef = primaryOffer?.deliverable ? ` sobre ${primaryOffer.deliverable}` : "";
  const priceTag = formatOfferPrice(primaryOffer);

  for (const lead of leads) {
    if (lead.dedup_status === "test_lead" || lead.source_ids.includes("test")) continue;
    if (CLOSED_STATES.has(lead.qualification_status)) continue;

    const leadTsSec = Math.floor(Date.parse(lead.received_at || lead.created_at) / 1000);
    if (!Number.isFinite(leadTsSec)) continue;
    const ageHours = Math.max(0, (now - leadTsSec) / 3600);
    if (ageHours < dormantHours) continue;

    const ageDays = Math.round(ageHours / 24);
    const primarySource = lead.source_ids[0] ?? "crm";
    const isQuote = lead.qualification_status === "quoted";

    if (isQuote) {
      if (coldQuotesCount >= cap) continue;
      coldQuotesCount += 1;
      items.push({
        target_type: "cold_quote",
        lead_id: lead.id,
        sale_id: null,
        source: primarySource,
        age_days: ageDays,
        channel_recommendation: "whatsapp",
        message_template: `Hola, retomando tu cotización${offerRef}${priceTag}. ¿Te queda alguna duda puntual de alcance o fecha para definir esta semana, o prefieres cerrarlo por ahora?`,
        idempotency_key: `react_quote:${input.businessId}:${lead.id}:${Math.floor(ageDays / 7)}`,
      });
    } else {
      if (dormantCount >= cap) continue;
      dormantCount += 1;
      items.push({
        target_type: "dormant_lead",
        lead_id: lead.id,
        sale_id: null,
        source: primarySource,
        age_days: ageDays,
        channel_recommendation: ageDays > 30 ? "sms_or_voice" : "whatsapp",
        message_template: `Hola, hace ${ageDays} días nos escribiste${offerRef}. ¿Sigues buscando resolverlo este mes? Si quieres te paso disponibilidad real sin compromiso.`,
        idempotency_key: `react_lead:${input.businessId}:${lead.id}:${Math.floor(ageDays / 14)}`,
      });
    }
  }

  for (const sale of sales) {
    if (sale.confirmation_basis === "synthetic_test_sale") continue;
    const confirmedSec = Math.floor(Date.parse(sale.confirmed_at) / 1000);
    if (!Number.isFinite(confirmedSec)) continue;
    const ageDays = Math.round(Math.max(0, now - confirmedSec) / 86400);
    if (ageDays < ltvMinDays || ageDays > ltvMaxDays) continue;
    if (ltvCount >= cap) continue;
    ltvCount += 1;

    const referralClause = input.referralIncentiveText?.trim()
      ? ` Si conoces a alguien que lo necesite, compartimos ${input.referralIncentiveText.trim()}.`
      : " Si sabes de alguien que lo necesite, con gusto le atendemos igual.";

    items.push({
      target_type: "ltv_followup_and_referral",
      lead_id: sale.lead_ids[0] ?? null,
      sale_id: sale.id,
      source: "post_sale_ltv",
      age_days: ageDays,
      channel_recommendation: "whatsapp",
      message_template: `Hola, ya pasaron ${ageDays} días desde tu compra${offerRef}. ¿Cómo te ha ido hasta hoy?${referralClause}`,
      idempotency_key: `ltv_sale:${input.businessId}:${sale.id}:${Math.floor(ageDays / 15)}`,
    });
  }

  return {
    status: primaryOffer ? "ready" : "no_offer_warning",
    business_id: input.businessId,
    offer_name: primaryOffer?.deliverable ?? null,
    summary: {
      dormant_leads_found: dormantCount,
      cold_quotes_found: coldQuotesCount,
      ltv_post_sale_opportunities: ltvCount,
      total_actionable: items.length,
    },
    sequences: items,
    anti_spam_guard:
      "Solo 1 toque por ventana con idempotency_key; respetar opt-out explícito y ventana Meta 24h usando ContentSid aprobado.",
  };
}
