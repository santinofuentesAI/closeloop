import { COUNTRY_MARKET_SOURCES, SupportedCountryCode } from "./country-intelligence.js";
import { auditWebPresence } from "../seo/audit.js";
import { MarketingStore } from "../workflows/store.js";

export interface CompetitorFootprintInput {
  workspaceId: string;
  businessId: string;
  actor: string;
  countryCode: string;
  competitorName: string;
  websiteUrl?: string | null;
  fetchImpl?: typeof fetch;
}

export interface CompetitorFootprintReport {
  status: "ok" | "invalid_input";
  plain_summary: string;
  competitor_name: string;
  country_code: string;
  what_we_could_see: {
    website_url: string | null;
    site_reachable: boolean | null;
    page_title: string | null;
    indexable: boolean | null;
    visible_word_count: number | null;
  };
  what_we_do_not_know: string[];
  official_desks_you_open_yourself: Array<{ name: string; url: string; what_it_is_for: string }>;
  hacienda_note: string;
  questions_for_a_real_customer: string[];
  not_a_dossier: string;
}

const REFUSED = [
  "Ventas, facturación y utilidad de la competencia.",
  "Si están al día con Hacienda, la CCSS o el SAT. Eso es de su cuenta, no de la nuestra.",
  "Cuánto gastan en anuncios.",
  "Cuántos empleados tienen, si no lo publicaron ellos.",
];

export async function buildCompetitorPublicFootprint(
  store: MarketingStore,
  input: CompetitorFootprintInput
): Promise<CompetitorFootprintReport> {
  const name = input.competitorName.trim();
  const country = input.countryCode.trim().toUpperCase();
  const catalog = COUNTRY_MARKET_SOURCES[country as SupportedCountryCode];
  if (!name || !catalog) {
    return {
      status: "invalid_input",
      plain_summary: "Escribe el nombre de la competencia y un país de la lista.",
      competitor_name: name,
      country_code: country,
      what_we_could_see: emptySeen(null),
      what_we_do_not_know: REFUSED,
      official_desks_you_open_yourself: [],
      hacienda_note: "Sin país no hay portal oficial que indicarte.",
      questions_for_a_real_customer: [],
      not_a_dossier: "Esto no es un expediente.",
    };
  }

  const website = input.websiteUrl?.trim() ? input.websiteUrl.trim() : null;
  let seen = emptySeen(website);
  if (website) {
    const audit = await auditWebPresence(store, {
      workspaceId: input.workspaceId,
      businessId: input.businessId,
      actor: input.actor,
      url: website,
      fetchImpl: input.fetchImpl,
    });
    seen = {
      website_url: website,
      site_reachable: audit.status === "ok" ? true : audit.status === "invalid_input" ? null : false,
      page_title: audit.page_signals?.title_preview ?? null,
      indexable: audit.indexable,
      visible_word_count: audit.page_signals?.visible_word_count ?? null,
    };
  }

  const desks = catalog.tax_and_legal_portals.slice(0, 3).map((portal) => ({
    name: portal.name,
    url: portal.url,
    what_it_is_for: "Tu trámite o la ley publicada. No es la declaración de tu competencia.",
  }));

  const siteLine = seen.page_title
    ? `Su página dice «${seen.page_title}».`
    : website
      ? "Pasaste una página y no pudimos leer un título claro."
      : "No pasaste su página, así que de su sitio no vimos nada.";

  return {
    status: "ok",
    plain_summary: `${name}: ${siteLine} No sabemos cuánto venden ni si están al día con el fisco. Pregúntale a un cliente qué usa hoy y cuánto pagó.`,
    competitor_name: name,
    country_code: country,
    what_we_could_see: seen,
    what_we_do_not_know: REFUSED,
    official_desks_you_open_yourself: desks,
    hacienda_note:
      "CloseLoop no entra a la cuenta de Hacienda, TRIBU, SAT ni ARCA de otra persona. Si un dato fiscal no está publicado por ellos, la respuesta es no sé.",
    questions_for_a_real_customer: [
      `La última vez que necesitaste esto, ¿usaste a ${name} o a otra persona?`,
      "¿Cuánto pagaste esa vez?",
      "¿Qué te faltó de lo que te dieron?",
    ],
    not_a_dossier:
      "Huella pública: la página que nos diste y los portales oficiales para que los abras tú. No es un informe de crédito, de impuestos ni de anuncios.",
  };
}

function emptySeen(website: string | null): CompetitorFootprintReport["what_we_could_see"] {
  return {
    website_url: website,
    site_reachable: null,
    page_title: null,
    indexable: null,
    visible_word_count: null,
  };
}
