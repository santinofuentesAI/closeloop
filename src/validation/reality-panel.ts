import crypto from "node:crypto";
import { onboardBusiness } from "../business/onboarding.js";
import {
  DecisionReport,
  EvidenceItem,
  KnowledgeSource,
  MarketingClaim,
  SourceFragment,
  nowUtc,
} from "../contracts/index.js";
import { dropBlockedAdvice, suspendedRecommendationTexts } from "../knowledge/rule-guard.js";
import { MarketingStore } from "../workflows/store.js";

export const REAL_CONVERSATIONS_NEEDED = 5;

const COUNTRY_PRESET: Record<string, { currency: string; timezone: string; moneyName: string }> = {
  CR: { currency: "CRC", timezone: "America/Costa_Rica", moneyName: "colones" },
  MX: { currency: "MXN", timezone: "America/Mexico_City", moneyName: "pesos" },
  AR: { currency: "ARS", timezone: "America/Argentina/Buenos_Aires", moneyName: "pesos" },
  PA: { currency: "USD", timezone: "America/Panama", moneyName: "dólares" },
  CO: { currency: "COP", timezone: "America/Bogota", moneyName: "pesos" },
  CL: { currency: "CLP", timezone: "America/Santiago", moneyName: "pesos" },
  ES: { currency: "EUR", timezone: "Europe/Madrid", moneyName: "euros" },
  US: { currency: "USD", timezone: "America/New_York", moneyName: "dólares" },
};

const PAST_BEHAVIOR =
  /\b(pagu[eé]|pag[uú]e|compr[eé]|us[eé]|llam[eé]|fui|gast[eé]|contrat[eé]|prob[eé]|ped[ií]|hac[ií]a|cobr[oó]|ya lo (resuelvo|hago)|el mes pasado|la semana pasada|ayer|hace \d+)\b/i;

export type PanelDecision = "inconclusive" | "continue" | "modify" | "stop";

export interface RealityPanelInput {
  workspaceId: string;
  businessId: string;
  actor: string;
  businessName: string;
  whatYouSell: string;
  whoBuys: string;
  problemYouSolve: string;
  countryCode: string;
  /** Whole currency units, already converted to minor by the caller when scale is 2. Null means "no sé". */
  priceMinor: number | null;
  costMinor: number | null;
  fixedMonthlyMinor: number | null;
}

export interface RealConversationInput {
  workspaceId: string;
  businessId: string;
  actor: string;
  whoTheyAre: string;
  whatTheyAlreadyDo: string;
  quoteAboutThePast: string;
  whatTheyPaidLastTimeMinor: number | null;
  happenedInLast30Days: boolean;
}

export interface PersonaTurn {
  persona_id: string;
  persona_name: string;
  what_they_would_say: string;
  question_for_a_real_person: string;
  evidence_state: "hypothesis";
}

export interface StoredConversation {
  id: string;
  who_they_are: string;
  counts: boolean;
  why_it_counts_or_not: string;
  happened_in_last_30_days: boolean;
  paid_last_time_minor: number | null;
}

export interface RealityPanelReport {
  status: "ok" | "invalid_input";
  method: "mirofish_hypothesis_plus_real_conversations";
  method_note: string;
  plain_summary: string;
  simulation_label: string;
  personas: PersonaTurn[];
  numbers: {
    money_name: string;
    price_minor: number | null;
    cost_minor: number | null;
    fixed_monthly_minor: number | null;
    money_left_per_sale_minor: number | null;
    sales_per_month_to_not_lose_money: number | null;
    missing_reasons: string[];
  };
  real_conversations: {
    counted: number;
    needed: number;
    ignored_because_they_are_not_about_the_past: number;
    items: StoredConversation[];
  };
  decision: PanelDecision;
  decision_basis: "simulation_only" | "incomplete_real_sample" | "real_conversations" | "declared_unit_economics";
  ready_to_spend_on_ads: false;
  limitations: string[];
  next_step_in_plain_spanish: string;
  dropped_advice: string[];
  report_id: string | null;
}

interface ConversationRecord {
  id: string;
  whoTheyAre: string;
  whatTheyAlreadyDo: string;
  quoteAboutThePast: string;
  paidMinor: number | null;
  happenedInLast30Days: boolean;
  counts: boolean;
  why: string;
}

function money(amountMinor: number | null, moneyName: string): string {
  if (amountMinor === null) return "no sé";
  const whole = Math.round(amountMinor / 100);
  return `${whole.toLocaleString("es-CR")} ${moneyName}`;
}

function breakEvenUnits(price: number | null, cost: number | null, fixed: number | null): {
  left: number | null;
  units: number | null;
  missing: string[];
} {
  const missing: string[] = [];
  if (price === null) missing.push("Falta el precio. Si no lo sabes, no lo inventes.");
  if (cost === null) missing.push("Falta cuánto te cuesta entregar una venta (material, tiempo, comisión).");
  if (fixed === null) missing.push("Falta cuánto gastas fijo al mes: alquiler, luz, internet y lo que te pagas tú.");
  if (price === null || cost === null) return { left: null, units: null, missing };
  const left = price - cost;
  if (fixed === null || left <= 0) return { left, units: null, missing };
  return { left, units: Math.ceil(fixed / left), missing };
}

function buildPersonas(input: RealityPanelInput, moneyName: string): PersonaTurn[] {
  const priceTalk =
    input.priceMinor === null
      ? "Ni siquiera me dices el precio. Si tengo que escribirte para saberlo, sigo de largo."
      : `Dices que cobras ${money(input.priceMinor, moneyName)}. Yo voy a comparar eso con lo que ya pagué la última vez.`;
  const costTalk =
    input.costMinor === null
      ? "Tú tampoco sabes si te queda plata. Yo no quiero ser el cliente con el que lo descubres."
      : "El costo lo escribiste tú. Si está mal, la cuenta de ganancia también está mal.";

  return [
    {
      persona_id: "ya_lo_resuelve",
      persona_name: "Alguien que ya lo resuelve de otra forma",
      what_they_would_say: `Hoy ya hago algo para «${input.problemYouSolve}». Cambiar me da pereza si no me ahorras un problema de esta semana.`,
      question_for_a_real_person: "¿Qué hiciste la última vez que te pasó esto, y cuánto te costó?",
      evidence_state: "hypothesis",
    },
    {
      persona_id: "sin_tiempo",
      persona_name: "Alguien ocupado",
      what_they_would_say: priceTalk,
      question_for_a_real_person: "¿Cuándo fue la última vez que pagaste por algo parecido y cómo lo encontraste?",
      evidence_state: "hypothesis",
    },
    {
      persona_id: "desconfiado",
      persona_name: "Alguien que no te conoce",
      what_they_would_say: `Vendes «${input.whatYouSell}» a «${input.whoBuys}». Hasta que una persona como yo me diga que ya te pagó, esto es un anuncio.`,
      question_for_a_real_person: "¿Conoces a alguien que ya haya pagado por esto? ¿Qué te contó que pasó?",
      evidence_state: "hypothesis",
    },
    {
      persona_id: "compara_precio",
      persona_name: "Alguien que compara precio",
      what_they_would_say: costTalk,
      question_for_a_real_person: "¿Cuánto pagaste la última vez, aunque haya sido a otra persona o lo hayas hecho tú?",
      evidence_state: "hypothesis",
    },
    {
      persona_id: "decide_acompanado",
      persona_name: "Alguien que decide con su pareja o su contador",
      what_they_would_say:
        input.fixedMonthlyMinor === null
          ? "No me puedes decir cuántas ventas al mes necesitas para no perder. Sin ese número, no lo llevo a la casa."
          : "Quiero el número escrito: cuántas ventas al mes para no perder, y qué pasa si el costo sube.",
      question_for_a_real_person: "¿Quién más tiene que decir que sí antes de que pagues, y qué número le vas a mostrar?",
      evidence_state: "hypothesis",
    },
  ];
}

function conversationCounts(input: RealConversationInput): { counts: boolean; why: string } {
  const pastText = `${input.whatTheyAlreadyDo}\n${input.quoteAboutThePast}`;
  const hasPast = PAST_BEHAVIOR.test(pastText) || input.whatTheyPaidLastTimeMinor !== null;
  if (!hasPast) {
    return {
      counts: false,
      why: "Esto habla de lo que haría en el futuro. No cuenta. Anota lo que ya hizo o lo que ya pagó.",
    };
  }
  if (input.quoteAboutThePast.trim().length < 12 && input.whatTheyAlreadyDo.trim().length < 12) {
    return { counts: false, why: "Falta la frase de lo que esa persona ya hizo." };
  }
  return {
    counts: true,
    why: "Cuenta: describe algo que ya pasó, no una promesa de comprar.",
  };
}

function readConversations(store: MarketingStore, workspaceId: string, businessId: string): ConversationRecord[] {
  const sources = store.listEntities<KnowledgeSource>(workspaceId, businessId, "O07_KnowledgeSource");
  const fragments = store.listEntities<SourceFragment>(workspaceId, businessId, "O08_SourceFragment");
  const records: ConversationRecord[] = [];
  for (const source of sources) {
    if (source.kind !== "real_customer_conversation") continue;
    const fragment = fragments.find((item) => item.source_id === source.id);
    if (!fragment) continue;
    try {
      const parsed = JSON.parse(fragment.original_text_or_asset) as ConversationRecord;
      if (parsed && typeof parsed.id === "string") records.push(parsed);
    } catch {
      continue;
    }
  }
  return records;
}

function baseFields(workspaceId: string, actor: string, ts: string) {
  return {
    workspace_id: workspaceId,
    schema_version: "1.0",
    created_at: ts,
    updated_at: ts,
    created_by: actor,
  };
}

function saveDecision(
  store: MarketingStore,
  input: { workspaceId: string; businessId: string; actor: string },
  report: Omit<RealityPanelReport, "report_id">,
  evidenceId: string
): string {
  const ts = nowUtc();
  const reportId = `drep_${crypto.randomUUID().slice(0, 12)}`;
  const decision: DecisionReport = {
    ...baseFields(input.workspaceId, input.actor, ts),
    id: reportId,
    business_id: input.businessId,
    experiment_ids: [],
    period: { start_at: ts, end_at: ts },
    evidence_ids: [evidenceId],
    calculations: {
      sales_per_month_to_not_lose_money: report.numbers.sales_per_month_to_not_lose_money,
      money_left_per_sale_minor: report.numbers.money_left_per_sale_minor,
      real_conversations_counted: report.real_conversations.counted,
      decision_basis: report.decision_basis,
    },
    limitations: report.limitations,
    decision: report.decision,
    rationale: report.plain_summary,
    owner: input.actor,
  };
  store.saveEntity(input.workspaceId, input.businessId, "O31_DecisionReport", decision);
  return reportId;
}

function ensureBusiness(store: MarketingStore, input: RealityPanelInput, currency: string, timezone: string): void {
  onboardBusiness(store, {
    workspaceId: input.workspaceId,
    businessId: input.businessId,
    actor: input.actor,
    name: input.businessName,
    sector: input.whatYouSell.slice(0, 80) || "por_definir",
    country: input.countryCode,
    timezone,
    reportingCurrency: currency,
    commercialOwner: input.actor,
    weeklyLeadsCapacity: null,
    responseSlaMinutes: null,
    paymentMethods: [],
    objectives: ["saber_si_el_negocio_se_sostiene"],
    typicalSalesCycleDays: null,
    websiteUrl: null,
    googleBusinessProfileUrl: null,
    brandTone: "claro",
    palette: [],
    offer: {
      audience: input.whoBuys,
      problem: input.problemYouSolve,
      deliverable: input.whatYouSell,
      priceAmountMinor: input.priceMinor,
      variableCostAmountMinor: input.costMinor,
      missingPriceReason: input.priceMinor === null ? "la_persona_dijo_que_no_sabe" : undefined,
      missingCostReason: input.costMinor === null ? "la_persona_dijo_que_no_sabe" : undefined,
    },
  });
}

function decide(input: RealityPanelInput, conversations: ConversationRecord[], left: number | null): {
  decision: PanelDecision;
  basis: RealityPanelReport["decision_basis"];
  summary: string;
  next: string;
} {
  const counted = conversations.filter((item) => item.counts);
  const withPain = counted.filter((item) => item.happenedInLast30Days);
  const withPayment = counted.filter((item) => item.paidMinor !== null);

  if (input.priceMinor !== null && input.costMinor !== null && left !== null && left <= 0) {
    return {
      decision: "stop",
      basis: "declared_unit_economics",
      summary: "Con los números que escribiste, en cada venta no queda plata. Parar aquí es aritmética, no una opinión.",
      next: "Revisa el costo o el precio antes de hablar con más gente y antes de pensar en anuncios.",
    };
  }

  if (counted.length < REAL_CONVERSATIONS_NEEDED) {
    const missing = REAL_CONVERSATIONS_NEEDED - counted.length;
    return {
      decision: "inconclusive",
      basis: counted.length === 0 ? "simulation_only" : "incomplete_real_sample",
      summary:
        counted.length === 0
          ? "Todavía no hablaste con nadie. Los cinco perfiles de abajo son un ensayo. No son clientes y no dicen si tu negocio funciona."
          : `Llevas ${counted.length} ${counted.length === 1 ? "conversación que cuenta" : "conversaciones que cuentan"}. Faltan ${missing}. Hasta llegar a ${REAL_CONVERSATIONS_NEEDED}, la respuesta sigue siendo: no se sabe.`,
      next: `Habla con una persona real y anota qué hizo la última vez. No le preguntes si te compraría. Faltan ${missing}.`,
    };
  }

  if (withPain.length >= 3 && withPayment.length >= 2) {
    return {
      decision: "continue",
      basis: "real_conversations",
      summary: `En ${counted.length} conversaciones, ${withPain.length} contaron un problema de los últimos 30 días y ${withPayment.length} dijeron cuánto pagaron. Eso es una señal en este grupo, no el mercado entero.`,
      next: "Cobra una prueba pequeña a la siguiente persona que ya tuvo el problema. No prendas anuncios todavía.",
    };
  }

  if (withPain.length <= 1) {
    return {
      decision: "stop",
      basis: "real_conversations",
      summary: `En estas ${counted.length} personas el problema casi no apareció. No gastes en anuncios con esta muestra.`,
      next: "Cambia a quién le hablas o qué problema describes, y junta otras 5 conversaciones sobre lo que ya hicieron.",
    };
  }

  return {
    decision: "modify",
    basis: "real_conversations",
    summary: "Hay algo de señal, mezclada. El problema aparece, pero todavía no hay suficientes pagos reales en el relato.",
    next: "En las próximas conversaciones pregunta cuánto pagaron la última vez. Sin ese número, no subas el precio ni la publicidad.",
  };
}

function persistHypothesis(
  store: MarketingStore,
  input: RealityPanelInput,
  personas: PersonaTurn[]
): string {
  const ts = nowUtc();
  const body = JSON.stringify({ personas, seed: input.whatYouSell, who: input.whoBuys });
  const hash = `sha256:${crypto.createHash("sha256").update(body).digest("hex")}`;
  const existing = store.findKnowledgeSourceByHash(input.workspaceId, input.businessId, hash);
  if (existing && typeof existing.id === "string") return existing.id;

  const sourceId = `src_${crypto.randomUUID().slice(0, 12)}`;
  const fragmentId = `frag_${crypto.randomUUID().slice(0, 12)}`;
  const claimId = `mc_${crypto.randomUUID().slice(0, 12)}`;
  const evidenceId = `ev_${crypto.randomUUID().slice(0, 12)}`;
  const fields = baseFields(input.workspaceId, input.actor, ts);

  const source: KnowledgeSource = {
    ...fields,
    id: sourceId,
    business_id: input.businessId,
    scope: "business_private",
    kind: "mirofish_hypothesis_panel",
    title: `Ensayo de personas para ${input.businessName}`,
    author: "closeloop_reality_panel",
    original_uri: `closeloop://reality/${input.businessId}/hypothesis`,
    received_at: ts,
    published_at: null,
    content_hash: hash,
    language: "es",
    access_status: "accessible",
    usage_scope: "hypothesis_not_customers",
    raw_asset_id: null,
  };
  store.saveEntity(input.workspaceId, input.businessId, "O07_KnowledgeSource", source);

  const fragment: SourceFragment = {
    ...fields,
    id: fragmentId,
    business_id: input.businessId,
    source_id: sourceId,
    locator: "panel:personas",
    original_text_or_asset: body,
    extraction_method: "deterministic_persona_rules",
    modality: "text",
    coverage: "five_fixed_personas",
    limitations: [
      "simulacion_adaptada_de_mirofish",
      "no_son_clientes_reales",
      "no_predice_ventas",
    ],
  };
  store.saveEntity(input.workspaceId, input.businessId, "O08_SourceFragment", fragment);

  const claim: MarketingClaim = {
    ...fields,
    id: claimId,
    business_id: input.businessId,
    source_fragment_ids: [fragmentId],
    statement: "Estos perfiles objetarían la oferta. Es una hipótesis, no una medición.",
    claim_type: "opinion",
    conditions: ["panel_de_cinco_perfiles", "sin_clientes_reales"],
    target_population: input.whoBuys,
    platform: "closeloop_reality_panel",
    period: "no_aplica_es_ensayo",
    claimed_outcome: "objeciones_a_probar_con_personas",
    review_status: "reviewed",
  };
  store.saveEntity(input.workspaceId, input.businessId, "O09_MarketingClaim", claim);

  const evidence: EvidenceItem = {
    ...fields,
    id: evidenceId,
    business_id: input.businessId,
    claim_id: claimId,
    source_fragment_ids: [fragmentId],
    evidence_kind: "hypothesis_panel",
    supports_or_challenges: "mixed",
    method: "mirofish_adapted_deterministic_personas",
    population: "perfiles_inventados",
    period: ts.slice(0, 10),
    limitations: ["no_usar_como_demanda_real"],
    accessed_at: ts,
  };
  store.saveEntity(input.workspaceId, input.businessId, "O10_EvidenceItem", evidence);
  return evidenceId;
}

export function recordRealConversation(
  store: MarketingStore,
  input: RealConversationInput
): { stored: ConversationRecord; report: RealityPanelReport | null } {
  const who = input.whoTheyAre.trim();
  const already = input.whatTheyAlreadyDo.trim();
  const quote = input.quoteAboutThePast.trim();
  if (!who || (!already && !quote)) {
    return { stored: emptyRejected(input), report: null };
  }

  const verdict = conversationCounts(input);
  const ts = nowUtc();
  const id = `conv_${crypto.randomUUID().slice(0, 12)}`;
  const record: ConversationRecord = {
    id,
    whoTheyAre: who,
    whatTheyAlreadyDo: already,
    quoteAboutThePast: quote,
    paidMinor: input.whatTheyPaidLastTimeMinor,
    happenedInLast30Days: input.happenedInLast30Days,
    counts: verdict.counts,
    why: verdict.why,
  };
  const body = JSON.stringify(record);
  const hash = `sha256:${crypto.createHash("sha256").update(`${input.businessId}\n${body}`).digest("hex")}`;
  const fields = baseFields(input.workspaceId, input.actor, ts);
  const source: KnowledgeSource = {
    ...fields,
    id: `src_${id}`,
    business_id: input.businessId,
    scope: "business_private",
    kind: "real_customer_conversation",
    title: `Conversación con ${who}`,
    author: "dueno_del_negocio",
    original_uri: `closeloop://reality/${input.businessId}/${id}`,
    received_at: ts,
    published_at: null,
    content_hash: hash,
    language: "es",
    access_status: "accessible",
    usage_scope: "observed_conversation",
    raw_asset_id: null,
  };
  store.saveEntity(input.workspaceId, input.businessId, "O07_KnowledgeSource", source);
  const fragment: SourceFragment = {
    ...fields,
    id: `frag_${id}`,
    business_id: input.businessId,
    source_id: source.id,
    locator: `conversation:${id}`,
    original_text_or_asset: body,
    extraction_method: "owner_typed_what_the_person_already_did",
    modality: "text",
    coverage: "one_person",
    limitations: ["muestra_chica", "lo_escribio_el_dueno", "no_es_una_grabacion"],
  };
  store.saveEntity(input.workspaceId, input.businessId, "O08_SourceFragment", fragment);
  return { stored: record, report: null };
}

function emptyRejected(input: RealConversationInput): ConversationRecord {
  return {
    id: "rejected",
    whoTheyAre: input.whoTheyAre,
    whatTheyAlreadyDo: input.whatTheyAlreadyDo,
    quoteAboutThePast: input.quoteAboutThePast,
    paidMinor: input.whatTheyPaidLastTimeMinor,
    happenedInLast30Days: input.happenedInLast30Days,
    counts: false,
    why: "Falta quién es y qué hizo. Sin eso no se guarda como conversación real.",
  };
}

export function runProductRealityPanel(
  store: MarketingStore,
  input: RealityPanelInput
): RealityPanelReport {
  const name = input.businessName.trim();
  const sell = input.whatYouSell.trim();
  const who = input.whoBuys.trim();
  const problem = input.problemYouSolve.trim();
  const country = input.countryCode.trim().toUpperCase();
  const preset = COUNTRY_PRESET[country];

  if (!name || !sell || !who || !problem || !preset) {
    return invalidReport("Escribe el nombre, qué vendes, a quién, el problema y un país de la lista.");
  }

  ensureBusiness(store, { ...input, businessName: name, whatYouSell: sell, whoBuys: who, problemYouSolve: problem, countryCode: country }, preset.currency, preset.timezone);

  const numbers = breakEvenUnits(input.priceMinor, input.costMinor, input.fixedMonthlyMinor);
  const personas = buildPersonas(
    { ...input, businessName: name, whatYouSell: sell, whoBuys: who, problemYouSolve: problem },
    preset.moneyName
  );
  const conversations = readConversations(store, input.workspaceId, input.businessId);
  const counted = conversations.filter((item) => item.counts);
  const ignored = conversations.length - counted.length;
  const verdict = decide(input, conversations, numbers.left);

  const suspended = suspendedRecommendationTexts(store, input.workspaceId, input.businessId);
  const candidateSteps = [
    verdict.next,
    numbers.units !== null
      ? `Para no perder dinero este mes necesitas unas ${numbers.units} ventas, si el gasto fijo y el costo están bien.`
      : "Cuando sepas precio, costo por venta y gasto fijo, aquí aparece cuántas ventas necesitas.",
    "No publiques anuncios desde esta pantalla.",
  ];
  const filtered = dropBlockedAdvice(candidateSteps, suspended);
  const limitations = [
    "El ensayo de cinco perfiles está adaptado de MiroFish (semilla, personas, informe). No usa su multitud de miles de agentes ni su reporte de modelo.",
    "Una simulación no es un cliente. La decisión solo sale de tus números o de conversaciones sobre lo que la gente ya hizo.",
    "Cinco personas no son el mercado de tu país.",
    "Esta pantalla no gasta dinero ni publica anuncios.",
    ...numbers.missing,
  ];

  const unitsSentence =
    numbers.units !== null
      ? `Con estos números necesitas unas ${numbers.units} ventas al mes para cubrir el gasto fijo.`
      : numbers.missing[0] ?? "Faltan números para saber cuántas ventas necesitas.";

  const reportWithoutId: Omit<RealityPanelReport, "report_id"> = {
    status: "ok",
    method: "mirofish_hypothesis_plus_real_conversations",
    method_note:
      "MiroFish (github.com/666ghj/MiroFish) simula reacciones. CloseLoop guarda ese ensayo como hipótesis y solo mueve la decisión con aritmética tuya o con conversaciones reales.",
    plain_summary: `${verdict.summary} ${unitsSentence}`,
    simulation_label: "Esto es un ensayo con perfiles inventados. No son clientes.",
    personas,
    numbers: {
      money_name: preset.moneyName,
      price_minor: input.priceMinor,
      cost_minor: input.costMinor,
      fixed_monthly_minor: input.fixedMonthlyMinor,
      money_left_per_sale_minor: numbers.left,
      sales_per_month_to_not_lose_money: numbers.units,
      missing_reasons: numbers.missing,
    },
    real_conversations: {
      counted: counted.length,
      needed: REAL_CONVERSATIONS_NEEDED,
      ignored_because_they_are_not_about_the_past: ignored,
      items: conversations.map((item) => ({
        id: item.id,
        who_they_are: item.whoTheyAre,
        counts: item.counts,
        why_it_counts_or_not: item.why,
        happened_in_last_30_days: item.happenedInLast30Days,
        paid_last_time_minor: item.paidMinor,
      })),
    },
    decision: verdict.decision,
    decision_basis: verdict.basis,
    ready_to_spend_on_ads: false,
    limitations,
    next_step_in_plain_spanish: filtered.kept[0] ?? verdict.next,
    dropped_advice: filtered.dropped,
  };

  const evidenceId = persistHypothesis(store, { ...input, businessName: name, countryCode: country }, personas);
  const reportId = saveDecision(store, input, reportWithoutId, evidenceId);
  return { ...reportWithoutId, report_id: reportId };
}

function invalidReport(message: string): RealityPanelReport {
  return {
    status: "invalid_input",
    method: "mirofish_hypothesis_plus_real_conversations",
    method_note: message,
    plain_summary: message,
    simulation_label: "Sin datos suficientes no hay ensayo ni clientes.",
    personas: [],
    numbers: {
      money_name: "",
      price_minor: null,
      cost_minor: null,
      fixed_monthly_minor: null,
      money_left_per_sale_minor: null,
      sales_per_month_to_not_lose_money: null,
      missing_reasons: [message],
    },
    real_conversations: {
      counted: 0,
      needed: REAL_CONVERSATIONS_NEEDED,
      ignored_because_they_are_not_about_the_past: 0,
      items: [],
    },
    decision: "inconclusive",
    decision_basis: "simulation_only",
    ready_to_spend_on_ads: false,
    limitations: [message],
    next_step_in_plain_spanish: message,
    dropped_advice: [],
    report_id: null,
  };
}

export function refreshRealityReport(
  store: MarketingStore,
  input: RealityPanelInput
): RealityPanelReport {
  return runProductRealityPanel(store, input);
}
