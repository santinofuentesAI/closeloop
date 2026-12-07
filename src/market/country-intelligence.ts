import crypto from "node:crypto";
import {
  KnowledgeSource,
  SourceFragment,
  nowUtc,
} from "../contracts/index.js";
import { MarketingStore } from "../workflows/store.js";
import { sanitizeUntrustedText } from "../connectors/apify/research.js";
import { parsePublicHttpUrl, safeFetchPublicUrl } from "../utils/url-safety.js";

export type SupportedCountryCode = "CR" | "MX" | "AR" | "PA" | "CO" | "CL" | "ES" | "US";

export interface CountryMarketSourceCatalog {
  country_code: SupportedCountryCode;
  country_name: string;
  currency: string;
  timezone: string;
  google_news_params: {
    hl: string;
    gl: string;
    ceid: string;
  };
  recommended_business_media: Array<{
    name: string;
    domain: string;
    focus: string;
  }>;
  official_stats_and_regulators: Array<{
    name: string;
    domain: string;
    role: string;
  }>;
  tax_and_legal_portals: Array<{
    name: string;
    domain: string;
    url: string;
    covers: string[];
  }>;
  startup_compliance_steps: string[];
  local_payment_methods: string[];
  local_trust_and_compliance_notes: string[];
}

export const COUNTRY_MARKET_SOURCES: Record<SupportedCountryCode, CountryMarketSourceCatalog> = {
  CR: {
    country_code: "CR",
    country_name: "Costa Rica",
    currency: "CRC",
    timezone: "America/Costa_Rica",
    google_news_params: { hl: "es-419", gl: "CR", ceid: "CR:es" },
    recommended_business_media: [
      { name: "El Financiero CR", domain: "elfinancierocr.com", focus: "Negocios, finanzas, pymes, inversión y consumo en Costa Rica" },
      { name: "La Nación (Economía)", domain: "nacion.com", focus: "Economía nacional, empleo y normativa local" },
      { name: "Semanario Universidad", domain: "semanariouniversidad.com", focus: "Análisis socioeconómico y consumo (UCR)" },
    ],
    official_stats_and_regulators: [
      { name: "BCCR (Banco Central de Costa Rica)", domain: "bccr.fi.cr", role: "Tipo de cambio, tasas e indicadores macroeconómicos" },
      { name: "MEIC", domain: "meic.go.cr", role: "Regulación PYME, promociones, precios y protección al consumidor" },
      { name: "OIJ", domain: "oij.poder-judicial.go.cr", role: "Alertas de estafas digitales y delitos informáticos" },
    ],
    tax_and_legal_portals: [
      {
        name: "TRIBU-CR / Oficina Virtual (Ministerio de Hacienda)",
        domain: "ovitribucr.hacienda.go.cr",
        url: "https://ovitribucr.hacienda.go.cr/",
        covers: [
          "Inscripción/actualización tributaria y actividad económica (CIIU)",
          "Tico Factura / Facturación Electrónica (credenciales y llave criptográfica .p12)",
          "Declaraciones de IVA, Renta y buzón oficial de notificaciones",
        ],
      },
      {
        name: "Ministerio de Hacienda Costa Rica",
        domain: "hacienda.go.cr",
        url: "https://www.hacienda.go.cr/",
        covers: ["Resoluciones tributarias vigentes", "Versiones de comprobantes electrónicos", "Calendario tributario"],
      },
      {
        name: "SCIJ / Procuraduría General de la República (Leyes CR)",
        domain: "pgrweb.go.cr",
        url: "https://www.pgrweb.go.cr/scij/",
        covers: ["Leyes oficiales, reglamentos y decretos por actividad económica (Ley 9635 IVA/Renta, Ley 7472 Consumidor, Ley 8968 Datos)"],
      },
      {
        name: "CCSS (Caja Costarricense de Seguro Social)",
        domain: "ccss.sa.cr",
        url: "https://www.ccss.sa.cr/",
        covers: ["Inscripción como trabajador independiente o patrono en SICERE", "Cargas sociales antes de contratar personal"],
      },
    ],
    startup_compliance_steps: [
      "Verificar dominio oficial '.hacienda.go.cr' antes de entrar a TRIBU-CR (ovitribucr.hacienda.go.cr) para evitar phishing.",
      "Definir código CIIU / actividad económica en TRIBU-CR y activar Facturación Electrónica (Tico Factura o software autorizado + llave .p12).",
      "Confirmar inscripción en CCSS (trabajador independiente o patrono) y póliza de Riesgos del Trabajo (INS) si contratas personal.",
      "Tramitar Patente Municipal y Permiso Sanitario de Funcionamiento (Ministerio de Salud) si hay local físico, alimentos o salud.",
    ],
    local_payment_methods: ["SINPE_MOVIL", "TASA_CERO", "TARJETA", "TRANSFERENCIA_IBAN"],
    local_trust_and_compliance_notes: [
      "Alta sensibilidad a estafas por Instagram/SINPE Móvil (MC-62): mostrar cédula jurídica/física, dirección verificable y GBP real.",
      "Rechazo marcado a 'precio por inbox' (MC-61): publicar rango o precio transparente en CRC/USD.",
    ],
  },
  MX: {
    country_code: "MX",
    country_name: "México",
    currency: "MXN",
    timezone: "America/Mexico_City",
    google_news_params: { hl: "es-419", gl: "MX", ceid: "MX:es-419" },
    recommended_business_media: [
      { name: "El Economista MX", domain: "eleconomista.com.mx", focus: "Finanzas, empresas, comercio electrónico y startups" },
      { name: "El Financiero MX", domain: "elfinanciero.com.mx", focus: "Mercados, consumo y macroeconomía" },
      { name: "Expansión MX", domain: "expansion.mx", focus: "Estrategia empresarial, retail y marketing" },
    ],
    official_stats_and_regulators: [
      { name: "INEGI", domain: "inegi.org.mx", role: "Demografía, directorios DENUE y censos económicos" },
      { name: "PROFECO", domain: "profeco.gob.mx", role: "Normas de publicidad veraz, precios totales y garantías" },
      { name: "Banxico", domain: "banxico.org.mx", role: "Tasas, CoDi/SPEI e inflación" },
    ],
    tax_and_legal_portals: [
      {
        name: "SAT (Servicio de Administración Tributaria)",
        domain: "sat.gob.mx",
        url: "https://www.sat.gob.mx/",
        covers: ["RFC, e.firma y Buzón Tributario", "Facturación Electrónica CFDI 4.0", "Regímenes RESICO / Actividad Empresarial / Personas Morales"],
      },
      {
        name: "Diario Oficial de la Federación (DOF)",
        domain: "dof.gob.mx",
        url: "https://www.dof.gob.mx/",
        covers: ["Resolución Miscelánea Fiscal", "NOMs sectoriales y reformas legales"],
      },
      {
        name: "IMSS Escritorio Virtual",
        domain: "imss.gob.mx",
        url: "https://www.imss.gob.mx/",
        covers: ["Registro patronal y altas de personal"],
      },
    ],
    startup_compliance_steps: [
      "Obtener RFC, e.firma y activar Buzón Tributario en sat.gob.mx antes de emitir el primer cobro formal.",
      "Evaluar con contador régimen fiscal adecuado (p. ej. RESICO vs Régimen General / SAS) y configurar emisión de CFDI 4.0.",
      "Publicar Aviso de Privacidad (LFPDPPP / INAI) y precios totales con IVA incluido conforme a PROFECO.",
    ],
    local_payment_methods: ["MSI", "SPEI", "OXXO_PAY", "MERCADO_PAGO", "TARJETA"],
    local_trust_and_compliance_notes: [
      "PROFECO exige precios totales con impuestos incluidos y términos claros en promociones/MSI.",
      "Meses Sin Intereses (MSI) reduce fuerte fricción en tickets medios/altos.",
    ],
  },
  AR: {
    country_code: "AR",
    country_name: "Argentina",
    currency: "ARS",
    timezone: "America/Argentina/Buenos_Aires",
    google_news_params: { hl: "es-419", gl: "AR", ceid: "AR:es-419" },
    recommended_business_media: [
      { name: "El Cronista", domain: "cronista.com", focus: "Finanzas, tipo de cambio, negocios y consumo" },
      { name: "Ámbito Financiero", domain: "ambito.com", focus: "Mercados, pymes y economía argentina" },
      { name: "Infobae Economía", domain: "infobae.com", focus: "Tendencias comerciales y consumo masivo" },
    ],
    official_stats_and_regulators: [
      { name: "INDEC", domain: "indec.gob.ar", role: "IPC, salarios y consumo" },
      { name: "CAME", domain: "redcame.org.ar", role: "Indicadores reales de ventas minoristas PYME" },
    ],
    tax_and_legal_portals: [
      {
        name: "ARCA (Agencia de Recaudación y Control Aduanero, ex AFIP)",
        domain: "arca.gob.ar",
        url: "https://www.arca.gob.ar/",
        covers: ["CUIT y Clave Fiscal", "Monotributo o Responsable Inscripto (IVA/Ganancias)", "Facturación Electrónica"],
      },
      {
        name: "Boletín Oficial de la República Argentina",
        domain: "boletinoficial.gob.ar",
        url: "https://www.boletinoficial.gob.ar/",
        covers: ["Leyes, resoluciones generales y normativa laboral/comercial"],
      },
    ],
    startup_compliance_steps: [
      "Tramitar CUIT, Clave Fiscal y alta en Monotributo o Régimen General (IVA/Ganancias) en arca.gob.ar + Ingresos Brutos provinciales.",
      "Habilitar punto de venta para Factura Electrónica y exhibir botón de arrepentimiento en ventas online (Defensa del Consumidor).",
    ],
    local_payment_methods: ["MERCADO_PAGO", "CUOTAS_SIN_INTERES", "MODO", "TRANSFERENCIA_ALIAS"],
    local_trust_and_compliance_notes: [
      "Alta sensibilidad a financiación en cuotas y transparencia de precio final / recargos.",
      "Vigilar variación semanal de costos de reposición para no destruir margen en `O03_Offer`.",
    ],
  },
  PA: {
    country_code: "PA",
    country_name: "Panamá",
    currency: "USD",
    timezone: "America/Panama",
    google_news_params: { hl: "es-419", gl: "PA", ceid: "PA:es" },
    recommended_business_media: [
      { name: "La Prensa Panamá (Economía)", domain: "prensa.com", focus: "Economía, banca, consumo y comercio local" },
      { name: "Capital Financiero", domain: "elcapitalfinanciero.com", focus: "Finanzas, bienes raíces y empresas en Panamá" },
    ],
    official_stats_and_regulators: [
      { name: "INEC Panamá", domain: "inec.gob.pa", role: "Estadísticas económicas y censos" },
      { name: "ACODECO", domain: "acodeco.gob.pa", role: "Protección al consumidor y verificación de publicidad" },
    ],
    tax_and_legal_portals: [
      {
        name: "DGI — e-Tax 2.0 (Ministerio de Economía y Finanzas)",
        domain: "dgi.mef.gob.pa",
        url: "https://dgi.mef.gob.pa/",
        covers: ["RUC / NIT", "Facturación Electrónica (SFEP)", "ITBMS y Declaración de Renta"],
      },
      {
        name: "PanamáEmprende (MICI)",
        domain: "panamaemprende.gob.pa",
        url: "https://www.panamaemprende.gob.pa/",
        covers: ["Aviso de Operación comercial", "Requisitos sectoriales de apertura"],
      },
    ],
    startup_compliance_steps: [
      "Generar Aviso de Operación en panamaemprende.gob.pa e inscribir RUC en DGI (e-Tax 2.0, dgi.mef.gob.pa).",
      "Configurar Facturación Electrónica (SFEP o PAC autorizado) y verificar obligación de ITBMS según umbral anual.",
    ],
    local_payment_methods: ["YAPPY", "ACH", "TARJETA_CLAVE", "VISA_MASTERCARD"],
    local_trust_and_compliance_notes: [
      "Precios en USD; habilitar Yappy y preparar información ROPO (ubicación exacta y stock para visita física).",
    ],
  },
  CO: {
    country_code: "CO",
    country_name: "Colombia",
    currency: "COP",
    timezone: "America/Bogota",
    google_news_params: { hl: "es-419", gl: "CO", ceid: "CO:es-419" },
    recommended_business_media: [
      { name: "Portafolio", domain: "portafolio.co", focus: "Empresas, pymes, consumo y economía colombiana" },
      { name: "La República", domain: "larepublica.co", focus: "Negocios, finanzas y sectores productivos" },
    ],
    official_stats_and_regulators: [
      { name: "DANE", domain: "dane.gov.co", role: "IPC, empleo y estadísticas sectoriales" },
      { name: "SIC (Superintendencia de Industria y Comercio)", domain: "sic.gov.co", role: "Protección al consumidor, datos personales y publicidad" },
    ],
    tax_and_legal_portals: [
      {
        name: "DIAN (Dirección de Impuestos y Aduanas Nacionales)",
        domain: "dian.gov.co",
        url: "https://www.dian.gov.co/",
        covers: ["RUT", "Facturación Electrónica UBL", "IVA, Retefuente y Renta"],
      },
      {
        name: "RUES / Confecámaras",
        domain: "rues.org.co",
        url: "https://www.rues.org.co/",
        covers: ["Matrícula Mercantil y Registro Único Empresarial"],
      },
    ],
    startup_compliance_steps: [
      "Inscribir RUT en dian.gov.co y Matrícula Mercantil en Cámara de Comercio / RUES.",
      "Habilitar Facturación Electrónica DIAN y política de tratamiento de datos (Ley 1581 / SIC).",
    ],
    local_payment_methods: ["NEQUI", "PSE", "DAVIPLATA", "TARJETA", "CONTRAENTREGA"],
    local_trust_and_compliance_notes: [
      "Ley 1581 de Habeas Data exige consentimiento explícito antes de mensajería comercial.",
      "Pago contraentrega y PSE/Nequi reducen desconfianza en e-commerce nuevo.",
    ],
  },
  CL: {
    country_code: "CL",
    country_name: "Chile",
    currency: "CLP",
    timezone: "America/Santiago",
    google_news_params: { hl: "es-419", gl: "CL", ceid: "CL:es-419" },
    recommended_business_media: [
      { name: "Diario Financiero", domain: "df.cl", focus: "Empresas, startups, mercados y economía chilena" },
      { name: "Pulso (La Tercera)", domain: "latercera.com", focus: "Negocios y consumo en Chile" },
    ],
    official_stats_and_regulators: [
      { name: "INE Chile", domain: "ine.gob.cl", role: "Estadísticas económicas y laborales" },
      { name: "SERNAC", domain: "sernac.cl", role: "Protección al consumidor, garantías y comercio electrónico" },
    ],
    tax_and_legal_portals: [
      {
        name: "SII (Servicio de Impuestos Internos)",
        domain: "sii.cl",
        url: "https://www.sii.cl/",
        covers: ["Inicio de Actividades y RUT", "DTE (Boleta / Factura Electrónica)", "F29 IVA mensual y Renta"],
      },
      {
        name: "Ley Chile (Biblioteca del Congreso Nacional)",
        domain: "bcn.cl",
        url: "https://www.bcn.cl/leychile/",
        covers: ["Leyes tributarias, laborales y Ley del Consumidor vigentes"],
      },
    ],
    startup_compliance_steps: [
      "Realizar Inicio de Actividades y habilitación de Boleta/Factura Electrónica (DTE) en sii.cl.",
      "Tramitar Patente Municipal y cumplir exigencias SERNAC sobre precio final y derecho a retracto.",
    ],
    local_payment_methods: ["WEBPAY_TRANSBANK", "MACH", "CUOTAS_SIN_INTERES", "TRANSFERENCIA"],
    local_trust_and_compliance_notes: [
      "SERNAC fiscaliza fuertemente precios finales, derecho a retracto y stock real en ofertas online.",
    ],
  },
  ES: {
    country_code: "ES",
    country_name: "España",
    currency: "EUR",
    timezone: "Europe/Madrid",
    google_news_params: { hl: "es", gl: "ES", ceid: "ES:es" },
    recommended_business_media: [
      { name: "Expansión", domain: "expansion.com", focus: "Empresas, mercados y economía en España" },
      { name: "Cinco Días", domain: "cincodias.elpais.com", focus: "Finanzas, pymes y normativa empresarial" },
    ],
    official_stats_and_regulators: [
      { name: "INE España", domain: "ine.es", role: "Estadísticas oficiales y demografía" },
      { name: "AEPD", domain: "aepd.es", role: "Cumplimiento RGPD / cookies / consentimiento" },
    ],
    tax_and_legal_portals: [
      {
        name: "AEAT (Agencia Estatal de Administración Tributaria)",
        domain: "agenciatributaria.es",
        url: "https://sede.agenciatributaria.gob.es/",
        covers: ["Alta censal (Modelo 036/037)", "IVA (Modelo 303), IRPF/Sociedades", "Certificado digital y Verifactu"],
      },
      {
        name: "BOE (Boletín Oficial del Estado)",
        domain: "boe.es",
        url: "https://www.boe.es/",
        covers: ["Legislación mercantil, fiscal, laboral y LSSI-CE / RGPD"],
      },
    ],
    startup_compliance_steps: [
      "Presentar alta censal en AEAT (Modelo 036/037) y alta en Seguridad Social (RETA si autónomo o régimen societario).",
      "Publicar Aviso Legal (LSSI-CE), Política de Privacidad y banner de cookies conforme a RGPD / AEPD.",
    ],
    local_payment_methods: ["BIZUM", "TARJETA_SEPA", "KLARNA_PLAZOS"],
    local_trust_and_compliance_notes: [
      "RGPD y EU AI Act Art. 50 exigen opt-in explícito, política de privacidad clara y transparencia en contenido sintético.",
    ],
  },
  US: {
    country_code: "US",
    country_name: "United States",
    currency: "USD",
    timezone: "America/New_York",
    google_news_params: { hl: "en-US", gl: "US", ceid: "US:en" },
    recommended_business_media: [
      { name: "Reuters Business", domain: "reuters.com", focus: "Macroeconomy, retail, and industry shifts" },
      { name: "Wall Street Journal", domain: "wsj.com", focus: "Corporate strategy and consumer trends" },
    ],
    official_stats_and_regulators: [
      { name: "U.S. Bureau of Labor Statistics (BLS)", domain: "bls.gov", role: "Wages, employment, and CPI" },
      { name: "FTC", domain: "ftc.gov", role: "Truth in advertising, AI testimonials, and endorsements" },
    ],
    tax_and_legal_portals: [
      {
        name: "IRS (Internal Revenue Service)",
        domain: "irs.gov",
        url: "https://www.irs.gov/",
        covers: ["EIN application", "Federal corporate/LLC tax filings", "1099 / W-2 payroll obligations"],
      },
      {
        name: "SBA (Small Business Administration)",
        domain: "sba.gov",
        url: "https://www.sba.gov/",
        covers: ["Federal & state business licenses/permits", "Startup compliance checklists"],
      },
    ],
    startup_compliance_steps: [
      "Form entity (LLC/Corp) at the state Secretary of State, obtain free EIN at irs.gov, and verify state sales tax nexus.",
      "Verify state/local licenses via sba.gov and enforce FTC ad/endorsement rules + CAN-SPAM / TCPA consent.",
    ],
    local_payment_methods: ["CREDIT_CARD", "APPLE_PAY", "ACH", "BNPL"],
    local_trust_and_compliance_notes: [
      "FTC strictly prohibits fake reviews, undisclosed endorsements, and synthetic AI testimonials presented as real customers (MC-24).",
    ],
  },
};

export interface FetchCountryNewsInput {
  workspaceId: string;
  businessId: string | null;
  actor: string;
  country: SupportedCountryCode;
  topicQuery: string;
  customRssUrl?: string | null;
  limit?: number;
  fetchImpl?: typeof fetch;
}

export interface ParsedNewsItem {
  title: string;
  link: string;
  published_at: string | null;
  publisher: string | null;
  sanitized_snippet: string;
}

export interface CountryMarketNewsResult {
  status: "ok" | "content_unavailable" | "provider_unavailable" | "invalid_input";
  missing_reason: string;
  country_catalog: CountryMarketSourceCatalog;
  queried_feed_url: string;
  items_count: number;
  items: ParsedNewsItem[];
  signal_themes: Array<{
    theme: string;
    mentions: number;
    sample_headline: string | null;
  }>;
  recommended_search_queries: string[];
  source: KnowledgeSource | null;
  fragment: SourceFragment | null;
}

function decodeXmlText(raw: string): string {
  const withoutCdata = raw.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1");
  return withoutCdata
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractXmlTag(block: string, tagName: string): string {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = block.match(re);
  return match?.[1] ? decodeXmlText(match[1]) : "";
}

/**
 * Parses RSS 2.0 XML `<item>` entries safely without executing external content (G12).
 */
export function extractMarketSignalThemes(
  items: ParsedNewsItem[],
): Array<{ theme: string; mentions: number; sample_headline: string | null }> {
  const rules: Array<{ theme: string; pattern: RegExp }> = [
    { theme: "pagos_y_fintech", pattern: /\b(sinpe|yappy|spei|mercado pago|pago|billetera|fintech|tarjeta|cuotas|credito)\b/i },
    { theme: "macro_e_inflacion", pattern: /\b(inflaci[oó]n|tasa|tipo de cambio|d[oó]lar|pib|banco central|bccr|banxico|ipc)\b/i },
    { theme: "pymes_y_consumo", pattern: /\b(pyme|pymes|mipymes|emprendedor|consumo|retail|comercio|ventas|ecommerce)\b/i },
    { theme: "regulacion_y_impuestos", pattern: /\b(ley|norma|impuesto|hacienda|sat|meic|profeco|afip|dian|sii|ftc|reglamento)\b/i },
    { theme: "empleo_y_talento", pattern: /\b(empleo|contrataci[oó]n|salario|talento|trabajo|desempleo|vacante)\b/i },
  ];

  return rules
    .map((rule) => {
      const matched = items.filter((item) => rule.pattern.test(`${item.title} ${item.sanitized_snippet}`));
      return {
        theme: rule.theme,
        mentions: matched.length,
        sample_headline: matched[0]?.title ?? null,
      };
    })
    .filter((entry) => entry.mentions > 0)
    .sort((a, b) => b.mentions - a.mentions);
}

export function buildRecommendedMarketQueries(
  catalog: CountryMarketSourceCatalog,
  topicQuery: string,
): string[] {
  const topic = topicQuery.trim() || "pymes negocios";
  const topOutlet = catalog.recommended_business_media[0]?.domain ?? "";
  return [
    `${topic} ${catalog.country_name}`,
    ...(topOutlet ? [`site:${topOutlet} ${topic}`] : []),
    `consumo comercio electronico ${catalog.country_name}`,
    `regulacion pymes ${catalog.country_name}`,
  ];
}

export function parseRssItems(xml: string, limit: number): ParsedNewsItem[] {
  const items: ParsedNewsItem[] = [];
  const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;

  while ((match = itemRe.exec(xml)) !== null) {
    const block = match[1] ?? "";
    const title = extractXmlTag(block, "title");
    const link = extractXmlTag(block, "link");
    const pubDate = extractXmlTag(block, "pubDate");
    const publisher = extractXmlTag(block, "source");
    const description = extractXmlTag(block, "description");
    if (!title || !link) continue;

    let isoPub: string | null = null;
    if (pubDate) {
      const parsedMs = Date.parse(pubDate);
      if (Number.isFinite(parsedMs)) {
        isoPub = new Date(parsedMs).toISOString().replace(/\.\d{3}Z$/, "Z");
      }
    }

    items.push({
      title: sanitizeUntrustedText(title),
      link,
      published_at: isoPub,
      publisher: publisher || null,
      sanitized_snippet: sanitizeUntrustedText(description.slice(0, 350)),
    });
    if (items.length >= limit) break;
  }

  return items;
}

/**
 * Fetches localized market & business news via country-specific Google News RSS (or validated custom RSS)
 * alongside the curated catalog of top local business media and official stats portals (MC-109, G12).
 */
export async function fetchCountryMarketNews(
  store: MarketingStore | null,
  input: FetchCountryNewsInput
): Promise<CountryMarketNewsResult> {
  const catalog = COUNTRY_MARKET_SOURCES[input.country];
  const limit = Math.min(30, Math.max(1, input.limit ?? 10));

  const recommendedQueries = buildRecommendedMarketQueries(catalog, input.topicQuery);

  let feedUrl: string;
  if (input.customRssUrl) {
    try {
      feedUrl = parsePublicHttpUrl(input.customRssUrl).toString();
    } catch (err) {
      return {
        status: "invalid_input",
        missing_reason: `RSS URL inválida: ${err instanceof Error ? err.message : "unknown"}`,
        country_catalog: catalog,
        queried_feed_url: input.customRssUrl,
        items_count: 0,
        items: [],
        signal_themes: [],
        recommended_search_queries: recommendedQueries,
        source: null,
        fragment: null,
      };
    }
  } else {
    const { hl, gl, ceid } = catalog.google_news_params;
    const q = input.topicQuery.trim()
      ? `${input.topicQuery.trim()} ${catalog.country_name}`
      : `economia negocios ${catalog.country_name}`;
    feedUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(gl)}&ceid=${encodeURIComponent(ceid)}`;
  }

  const fetchFn = input.fetchImpl ?? fetch;
  let res: Response;
  let xml = "";
  try {
    res = await safeFetchPublicUrl(
      feedUrl,
      {
        method: "GET",
        signal: AbortSignal.timeout(10000),
      },
      fetchFn
    );
    xml = await res.text();
  } catch (err) {
    return {
      status: "provider_unavailable",
      missing_reason: `Error consultando feed RSS de noticias (${catalog.country_code}): ${err instanceof Error ? err.message : "unknown"}`,
      country_catalog: catalog,
      queried_feed_url: feedUrl,
      items_count: 0,
      items: [],
      signal_themes: [],
      recommended_search_queries: recommendedQueries,
      source: null,
      fragment: null,
    };
  }

  if (!res.ok) {
    return {
      status: "provider_unavailable",
      missing_reason: `Feed RSS devolvió HTTP ${res.status}.`,
      country_catalog: catalog,
      queried_feed_url: feedUrl,
      items_count: 0,
      items: [],
      signal_themes: [],
      recommended_search_queries: recommendedQueries,
      source: null,
      fragment: null,
    };
  }

  const items = parseRssItems(xml, limit);
  if (items.length === 0) {
    return {
      status: "content_unavailable",
      missing_reason: `No se encontraron titulares en el feed para "${input.topicQuery}" en ${catalog.country_name}.`,
      country_catalog: catalog,
      queried_feed_url: feedUrl,
      items_count: 0,
      items: [],
      signal_themes: [],
      recommended_search_queries: recommendedQueries,
      source: null,
      fragment: null,
    };
  }

  let source: KnowledgeSource | null = null;
  let fragment: SourceFragment | null = null;
  if (store) {
    const ts = nowUtc();
    const raw = JSON.stringify(items);
    const hash = `sha256:${crypto.createHash("sha256").update(`${feedUrl}:${raw}`).digest("hex")}`;
    const scope: KnowledgeSource["scope"] =
      input.businessId !== null ? "business_private" : "public_reference";

    const existing = store.findKnowledgeSourceByHash(
      input.workspaceId,
      input.businessId,
      hash
    );
    if (existing) {
      source = existing as KnowledgeSource;
      if (input.businessId !== null) {
        const frags = store.listEntities<SourceFragment>(
          input.workspaceId,
          input.businessId,
          "O08_SourceFragment"
        );
        fragment = frags.find((f) => f.source_id === source?.id) ?? null;
      }
    } else {
      source = store.saveEntity<KnowledgeSource>(
        input.workspaceId,
        input.businessId,
        "O07_KnowledgeSource",
        {
          id: `src_${crypto.randomUUID().slice(0, 12)}`,
          workspace_id: input.workspaceId,
          schema_version: "1.0",
          created_at: ts,
          updated_at: ts,
          created_by: input.actor,
          business_id: input.businessId,
          scope,
          kind: `country_news_rss:${catalog.country_code}`,
          title: sanitizeUntrustedText(`Noticias ${catalog.country_name}: ${input.topicQuery}`),
          author: catalog.country_code,
          original_uri: feedUrl,
          received_at: ts,
          published_at: null,
          content_hash: hash,
          language: catalog.google_news_params.hl,
          access_status: "accessible",
          usage_scope: scope === "business_private" ? "business_research_only" : "public_reference",
          raw_asset_id: null,
        }
      );

      fragment = store.saveEntity<SourceFragment>(
        input.workspaceId,
        input.businessId,
        "O08_SourceFragment",
        {
          id: `frag_${crypto.randomUUID().slice(0, 12)}`,
          workspace_id: input.workspaceId,
          schema_version: "1.0",
          created_at: ts,
          updated_at: ts,
          created_by: input.actor,
          business_id: input.businessId,
          source_id: source.id,
          locator: `rss:${catalog.country_code}`,
          original_text_or_asset: sanitizeUntrustedText(raw),
          extraction_method: "rss_xml_item_parser",
          modality: "web_summary",
          coverage: "headlines_and_snippets_only",
          limitations: ["news_headlines_do_not_replace_direct_customer_validation_O15"],
        }
      );
    }
  }

  return {
    status: "ok",
    missing_reason: "",
    country_catalog: catalog,
    queried_feed_url: feedUrl,
    items_count: items.length,
    items,
    signal_themes: extractMarketSignalThemes(items),
    recommended_search_queries: recommendedQueries,
    source,
    fragment,
  };
}

export interface LookupCountryTaxAndLawsInput {
  workspaceId: string;
  businessId: string | null;
  actor: string;
  country: SupportedCountryCode;
  businessNiche: string;
  topic?: string | null;
  fetchLive?: boolean;
  targetPortalUrl?: string | null;
  limit?: number;
  fetchImpl?: typeof fetch;
}

export interface OfficialPortalSnapshot {
  portal_url: string;
  http_status: number | null;
  access_status: "ok" | "auth_required" | "provider_unavailable";
  title_sanitized: string | null;
  headings_sanitized: string[];
  missing_reason: string | null;
}

export interface CountryTaxAndLawsResult {
  status: "ok" | "invalid_input" | "partial" | "auth_required" | "provider_unavailable";
  missing_reason: string;
  country_code: SupportedCountryCode;
  country_name: string;
  business_niche: string;
  tax_and_legal_portals: CountryMarketSourceCatalog["tax_and_legal_portals"];
  startup_compliance_steps: string[];
  niche_specific_checks: string[];
  official_site_search_queries: string[];
  portal_snapshot: OfficialPortalSnapshot | null;
  official_news_items: ParsedNewsItem[];
  source: KnowledgeSource | null;
  legal_and_tax_disclaimer: string;
}

function buildNicheSpecificRegulatoryChecks(
  countryName: string,
  nicheRaw: string,
): string[] {
  const niche = nicheRaw.toLowerCase();
  const checks: string[] = [];

  if (/(salud|cl[ií]nica|dental|odont|m[eé]dic|est[eé]tica|farmac|health|clinic)/.test(niche)) {
    checks.push(
      `Nicho salud en ${countryName}: verificar habilitación/permiso sanitario del Ministerio de Salud/COFEPRIS/ANMAT/INVIMA y colegiatura profesional antes de pautar publicidad médica.`,
    );
  }
  if (/(aliment|restaurante|caf[eé]|panader|comida|food|bakery)/.test(niche)) {
    checks.push(
      `Nicho alimentos en ${countryName}: confirmar registro sanitario, carné/certificado de manipulación de alimentos, patente comercial y etiquetado nutricional si aplica.`,
    );
  }
  if (/(ecommerce|tienda|venta|retail|producto|shop|online)/.test(niche)) {
    checks.push(
      `Comercio / e-commerce en ${countryName}: publicar precios finales con impuestos incluidos, políticas de garantía/retracto, comprobante electrónico y aviso de privacidad/datos personales.`,
    );
  }
  if (/(solar|construc|ingenier|inmobili|taller|auto|hogar)/.test(niche)) {
    checks.push(
      `Servicios técnicos / construcción en ${countryName}: validar permisos municipales, seguros de responsabilidad civil / riesgos del trabajo y contratos escritos con alcance claro.`,
    );
  }
  if (/(saas|software|agencia|consult|marketing|educaci[oó]n|coaching|b2b)/.test(niche)) {
    checks.push(
      `Servicios profesionales / digitales en ${countryName}: verificar código CIIU/actividad económica correcto, retenciones por servicios profesionales/B2B y facturación local vs exportación de servicios.`,
    );
  }
  if (checks.length === 0) {
    checks.push(
      `Validar el código de actividad económica (CIIU/giro) exacto para "${nicheRaw}" en el portal tributario oficial de ${countryName} y consultar permisos municipales locales.`,
    );
  }
  return checks;
}

/**
 * Looks up official country tax portals (e.g. TRIBU-CR Hacienda in CR, SAT in MX, ARCA in AR, DGI in PA,
 * DIAN in CO, SII in CL, AEAT in ES, IRS in US), curated legal gazettes, niche-specific compliance checks,
 * and optional live inspection of official portals/feeds with strict SSRF & G12 guards.
 */
export async function lookupCountryTaxAndLaws(
  store: MarketingStore | null,
  input: LookupCountryTaxAndLawsInput,
): Promise<CountryTaxAndLawsResult> {
  const catalog = COUNTRY_MARKET_SOURCES[input.country];
  const disclaimer =
    "Orientación informativa basada en portales oficiales y leyes públicas (G02/G04): no sustituye asesoría contable (CPA) ni legal profesional. Verifica siempre tasas y plazos vigentes con un profesional habilitado en el país.";

  const niche = input.businessNiche.trim();
  if (!catalog || !niche) {
    return {
      status: "invalid_input",
      missing_reason: "Se requiere country soportado y businessNiche no vacío.",
      country_code: input.country,
      country_name: catalog?.country_name ?? input.country,
      business_niche: input.businessNiche,
      tax_and_legal_portals: catalog?.tax_and_legal_portals ?? [],
      startup_compliance_steps: catalog?.startup_compliance_steps ?? [],
      niche_specific_checks: [],
      official_site_search_queries: [],
      portal_snapshot: null,
      official_news_items: [],
      source: null,
      legal_and_tax_disclaimer: disclaimer,
    };
  }

  const topicSuffix = input.topic?.trim() ? input.topic.trim() : `${niche} impuestos facturacion`;
  const officialQueries = catalog.tax_and_legal_portals.map(
    (p) => `site:${p.domain} ${topicSuffix}`,
  );
  const nicheChecks = buildNicheSpecificRegulatoryChecks(catalog.country_name, niche);

  const primaryPortal = catalog.tax_and_legal_portals[0];
  let portalUrl = primaryPortal?.url ?? "";
  if (input.targetPortalUrl && input.targetPortalUrl.trim()) {
    try {
      portalUrl = parsePublicHttpUrl(input.targetPortalUrl.trim()).toString();
    } catch (err) {
      return {
        status: "invalid_input",
        missing_reason: `targetPortalUrl inválida o bloqueada por SSRF: ${err instanceof Error ? err.message : "unknown"}`,
        country_code: catalog.country_code,
        country_name: catalog.country_name,
        business_niche: niche,
        tax_and_legal_portals: catalog.tax_and_legal_portals,
        startup_compliance_steps: catalog.startup_compliance_steps,
        niche_specific_checks: nicheChecks,
        official_site_search_queries: officialQueries,
        portal_snapshot: null,
        official_news_items: [],
        source: null,
        legal_and_tax_disclaimer: disclaimer,
      };
    }
  }

  if (!input.fetchLive) {
    return {
      status: "ok",
      missing_reason: "",
      country_code: catalog.country_code,
      country_name: catalog.country_name,
      business_niche: niche,
      tax_and_legal_portals: catalog.tax_and_legal_portals,
      startup_compliance_steps: catalog.startup_compliance_steps,
      niche_specific_checks: nicheChecks,
      official_site_search_queries: officialQueries,
      portal_snapshot: null,
      official_news_items: [],
      source: null,
      legal_and_tax_disclaimer: disclaimer,
    };
  }

  const fetchFn = input.fetchImpl ?? fetch;
  let portalSnapshot: OfficialPortalSnapshot | null = null;
  if (portalUrl) {
    try {
      const portalRes = await safeFetchPublicUrl(
        portalUrl,
        {
          method: "GET",
          headers: { "User-Agent": "CloseLoop/1.0" },
          signal: AbortSignal.timeout(10000),
        },
        fetchFn
      );
      if (portalRes.status === 401 || portalRes.status === 403) {
        portalSnapshot = {
          portal_url: portalUrl,
          http_status: portalRes.status,
          access_status: "auth_required",
          title_sanitized: null,
          headings_sanitized: [],
          missing_reason: `El portal oficial devolvió HTTP ${portalRes.status} (requiere sesión/autenticación o acceso directo desde navegador del usuario; sin bypass G08).`,
        };
      } else if (!portalRes.ok) {
        portalSnapshot = {
          portal_url: portalUrl,
          http_status: portalRes.status,
          access_status: "provider_unavailable",
          title_sanitized: null,
          headings_sanitized: [],
          missing_reason: `HTTP ${portalRes.status} al consultar ${portalUrl}.`,
        };
      } else {
        const html = await portalRes.text();
        const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const headings = [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
          .map((m) => sanitizeUntrustedText(decodeXmlText(m[1] ?? "")))
          .filter((h) => h.length > 0 && h !== "[UNTRUSTED_EXTERNAL_DATA] [/UNTRUSTED_EXTERNAL_DATA]")
          .slice(0, 8);
        portalSnapshot = {
          portal_url: portalUrl,
          http_status: portalRes.status,
          access_status: "ok",
          title_sanitized: titleMatch?.[1]
            ? sanitizeUntrustedText(decodeXmlText(titleMatch[1]))
            : null,
          headings_sanitized: headings,
          missing_reason: null,
        };
      }
    } catch (err) {
      portalSnapshot = {
        portal_url: portalUrl,
        http_status: null,
        access_status: "provider_unavailable",
        title_sanitized: null,
        headings_sanitized: [],
        missing_reason: `Error consultando portal oficial (${portalUrl}): ${err instanceof Error ? err.message : "unknown"}`,
      };
    }
  }

  // Also fetch official-domain news / regulatory notices via Google News RSS scoped to official domains
  const limit = Math.min(20, Math.max(1, input.limit ?? 8));
  const domainFilter = catalog.tax_and_legal_portals
    .slice(0, 3)
    .map((p) => `site:${p.domain}`)
    .join(" OR ");
  const { hl, gl, ceid } = catalog.google_news_params;
  const rssQuery = `(${domainFilter}) ${topicSuffix}`;
  const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(rssQuery)}&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(gl)}&ceid=${encodeURIComponent(ceid)}`;

  let rssItems: ParsedNewsItem[] = [];
  try {
    const rssRes = await safeFetchPublicUrl(
      rssUrl,
      {
        method: "GET",
        signal: AbortSignal.timeout(10000),
      },
      fetchFn
    );
    if (rssRes.ok) {
      const xml = await rssRes.text();
      rssItems = parseRssItems(xml, limit);
    }
  } catch {
    rssItems = [];
  }

  let source: KnowledgeSource | null = null;
  if (store && (portalSnapshot?.access_status === "ok" || rssItems.length > 0)) {
    const ts = nowUtc();
    const rawPayload = JSON.stringify({
      country: catalog.country_code,
      niche,
      portal: portalSnapshot,
      rssItems,
    });
    const hash = `sha256:${crypto.createHash("sha256").update(rawPayload).digest("hex")}`;
    const existing = store.findKnowledgeSourceByHash(
      input.workspaceId,
      input.businessId,
      hash,
    );
    if (existing) {
      source = existing as KnowledgeSource;
    } else {
      const scope: KnowledgeSource["scope"] =
        input.businessId !== null ? "business_private" : "public_reference";
      source = store.saveEntity<KnowledgeSource>(
        input.workspaceId,
        input.businessId,
        "O07_KnowledgeSource",
        {
          id: `src_tax_${crypto.randomUUID().slice(0, 12)}`,
          workspace_id: input.workspaceId,
          schema_version: "1.0",
          created_at: ts,
          updated_at: ts,
          created_by: input.actor,
          business_id: input.businessId,
          scope,
          kind: `country_tax_laws:${catalog.country_code}`,
          title: sanitizeUntrustedText(`Impuestos y Leyes ${catalog.country_name}: ${niche}`),
          author: catalog.country_code,
          original_uri: portalUrl || rssUrl,
          received_at: ts,
          published_at: null,
          content_hash: hash,
          language: catalog.google_news_params.hl,
          access_status: "accessible",
          usage_scope: scope === "business_private" ? "business_research_only" : "public_reference",
          raw_asset_id: null,
        },
      );
    }
  }

  const finalStatus: CountryTaxAndLawsResult["status"] =
    portalSnapshot?.access_status === "ok" || rssItems.length > 0
      ? portalSnapshot?.access_status === "auth_required"
        ? "partial"
        : "ok"
      : portalSnapshot?.access_status === "auth_required"
        ? "auth_required"
        : "provider_unavailable";

  return {
    status: finalStatus,
    missing_reason: portalSnapshot?.missing_reason ?? "",
    country_code: catalog.country_code,
    country_name: catalog.country_name,
    business_niche: niche,
    tax_and_legal_portals: catalog.tax_and_legal_portals,
    startup_compliance_steps: catalog.startup_compliance_steps,
    niche_specific_checks: nicheChecks,
    official_site_search_queries: officialQueries,
    portal_snapshot: portalSnapshot,
    official_news_items: rssItems,
    source,
    legal_and_tax_disclaimer: disclaimer,
  };
}
