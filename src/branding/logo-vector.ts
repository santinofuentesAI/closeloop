/**
 * Wordmark. A geometric icon inside a circle is rejected: that output
 * was delivered and it does not look like a logo.
 * A symbol is accepted only as paths from a drawing, never as a seal.
 * This is a proposal. The business did not hand over an SVG.
 */

export const TYPE_PAIRS = [
  "fraunces_source",
  "newsreader_source",
  "oswald_source",
  "source_serif_source",
] as const;

export type TypePair = (typeof TYPE_PAIRS)[number];

export interface TypePairSpec {
  id: TypePair;
  display_family: string;
  text_family: string;
  license: "SIL Open Font License 1.1";
  /** A poster, logo, or ad set in this face can be sold. The .ttf cannot be sold by itself. */
  commercial_use: true;
  /** Average letter width, in ems, so the name is sized to the measure. */
  em_width: number;
  /** Extra space between letters, in ems. Negative pulls a condensed face together. */
  tracking_em: number;
  place_tracking: number;
  specimen_url: string;
  text_specimen_url: string;
  fits: string;
}

export const TYPE_PAIR_SPECS: Record<TypePair, TypePairSpec> = {
  fraunces_source: {
    id: "fraunces_source",
    display_family: "Fraunces",
    text_family: "Source Sans 3 ExtraLight",
    license: "SIL Open Font License 1.1",
    commercial_use: true,
    em_width: 0.7,
    tracking_em: 0.012,
    place_tracking: 2.8,
    specimen_url: "https://fonts.google.com/specimen/Fraunces",
    text_specimen_url: "https://fonts.google.com/specimen/Source+Sans+3",
    fits: "Pastelería. El nombre es el logo. Fraunces lleva el peso.",
  },
  newsreader_source: {
    id: "newsreader_source",
    display_family: "Newsreader 16pt 16pt",
    text_family: "Source Sans 3 ExtraLight",
    license: "SIL Open Font License 1.1",
    commercial_use: true,
    em_width: 0.64,
    tracking_em: -0.008,
    place_tracking: 2.6,
    specimen_url: "https://fonts.google.com/specimen/Newsreader",
    text_specimen_url: "https://fonts.google.com/specimen/Source+Sans+3",
    fits: "Restaurante. Newsreader se lee entero, sin un ícono al lado.",
  },
  oswald_source: {
    id: "oswald_source",
    display_family: "Oswald",
    text_family: "Source Sans 3 ExtraLight",
    license: "SIL Open Font License 1.1",
    commercial_use: true,
    em_width: 0.48,
    tracking_em: -0.035,
    place_tracking: 3.4,
    specimen_url: "https://fonts.google.com/specimen/Oswald",
    text_specimen_url: "https://fonts.google.com/specimen/Source+Sans+3",
    fits: "Soda. Oswald es la condensada de un letrero pintado.",
  },
  source_serif_source: {
    id: "source_serif_source",
    display_family: "Source Serif 4",
    text_family: "Source Sans 3 ExtraLight",
    license: "SIL Open Font License 1.1",
    commercial_use: true,
    em_width: 0.66,
    tracking_em: 0.008,
    place_tracking: 2.4,
    specimen_url: "https://fonts.google.com/specimen/Source+Serif+4",
    text_specimen_url: "https://fonts.google.com/specimen/Source+Sans+3",
    fits: "Mercado. Source Serif 4 en el nombre, sin sello.",
  },
};

export interface LogoPalette {
  paper: string;
  ink: string;
  accent: string;
}

export interface ColorLogoInput {
  name: string;
  place: string | null;
  typePair: string;
  priceLine: string | null;
  palette: Partial<LogoPalette> | null;
  /** Paths of a drawing. A circle seal or an icon made of rects is refused. */
  symbolSvg: string | null;
}

export interface ColorLogoDraft {
  status: "draft" | "invalid_input";
  official_logo: false;
  missing_reason: string;
  plain_summary: string;
  typography: TypePairSpec | null;
  palette: LogoPalette | null;
  contrast_ink_on_paper: number | null;
  contrast_accent_on_paper: number | null;
  svg: string | null;
  rejected: string[];
  raster_with: string;
}

const PAPER = "#F3EEE6";
const INK = "#1A1612";
const ACCENT = "#7A3E2A";

const REJECTED = [
  "Un ícono geométrico (óvalo, trapezoide, gajo de tres trazos, franjas) dentro de uno o dos círculos.",
  "Pegar ese cuadrado encima de una foto generada y llamarlo anuncio.",
  "Dejar que un modelo de imagen escriba el nombre.",
  "Copiar el trazo de una marca ajena.",
];

function channel(c: number): number {
  const unit = c / 255;
  return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
}

export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = Number.parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const bl = n & 255;
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(bl);
  };
  const lighter = Math.max(lum(a), lum(b));
  const darker = Math.min(lum(a), lum(b));
  return (lighter + 0.05) / (darker + 0.05);
}

function isTypePair(value: string): value is TypePair {
  return (TYPE_PAIRS as readonly string[]).includes(value);
}

function isHex(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value);
}

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function invalid(summary: string): ColorLogoDraft {
  return {
    status: "invalid_input",
    official_logo: false,
    missing_reason: "El negocio no entregó un SVG. Esto no es un logo aprobado.",
    plain_summary: summary,
    typography: null,
    palette: null,
    contrast_ink_on_paper: null,
    contrast_accent_on_paper: null,
    svg: null,
    rejected: REJECTED,
    raster_with: "No hay archivo.",
  };
}

function symbolIsForbidden(symbol: string): string | null {
  if (/<script|on\w+\s*=|javascript:/i.test(symbol)) {
    return "El dibujo trae código. No entra.";
  }
  if (/<image\b/i.test(symbol)) {
    return "Un logo no lleva una foto embebida.";
  }
  const circles = symbol.match(/<circle\b/gi)?.length ?? 0;
  if (circles >= 1) {
    return "Un círculo alrededor del dibujo es el sello que ya se rechazó.";
  }
  if (!/<path\b/i.test(symbol)) {
    return "El símbolo tiene que ser un dibujo en trazos (path), no rectángulos ni elipses sueltos.";
  }
  return null;
}

function fontStack(display: string): string {
  const quoted = display.includes(" ") ? `"${display}"` : display;
  return display === "Oswald" ? `${quoted}, sans-serif` : `${quoted}, serif`;
}

function nameFontSize(name: string, emWidth: number, trackingEm: number): number {
  const gaps = Math.max(0, name.length - 1);
  const ems = name.length * emWidth + gaps * trackingEm;
  const fitted = 800 / ems;
  return Math.round(Math.min(128, Math.max(68, fitted)));
}

function lockupYs(
  nameSize: number,
  hasPlace: boolean,
  hasPrice: boolean,
): { nameY: number; ruleY: number; placeY: number; priceY: number } {
  const capTop = -nameSize * 0.72;
  const ruleY = Math.round(nameSize * 0.22);
  const placeY = ruleY + 50;
  const priceY = placeY + 46;
  const bottom = hasPrice ? priceY + 10 : hasPlace ? placeY + 8 : nameSize * 0.08;
  const shift = 524 - (capTop + bottom) / 2;
  return {
    nameY: Math.round(shift),
    ruleY: Math.round(ruleY + shift),
    placeY: Math.round(placeY + shift),
    priceY: Math.round(priceY + shift),
  };
}

export function buildColorLogo(input: ColorLogoInput): ColorLogoDraft {
  const name = input.name.trim();
  const place = input.place?.trim() ?? "";
  if (!name || name.length > 32) {
    return invalid("El nombre tiene que existir y caber en una línea (hasta 32 caracteres).");
  }
  if (place.length > 40) {
    return invalid("El lugar es demasiado largo para el logo.");
  }
  if (input.priceLine && input.priceLine.trim().length > 48) {
    return invalid("La línea de precio es demasiado larga. Escríbela con la palabra colones.");
  }
  if (!isTypePair(input.typePair)) {
    return invalid(`La tipografía no está en el catálogo. Usa una de: ${TYPE_PAIRS.join(", ")}.`);
  }

  const symbol = input.symbolSvg?.trim() ?? "";
  if (symbol) {
    const why = symbolIsForbidden(symbol);
    if (why) return invalid(why);
  }

  const palette: LogoPalette = {
    paper: input.palette?.paper ?? PAPER,
    ink: input.palette?.ink ?? INK,
    accent: input.palette?.accent ?? ACCENT,
  };
  if (!isHex(palette.paper) || !isHex(palette.ink) || !isHex(palette.accent)) {
    return invalid("Cada color tiene que ser un hex de 6 dígitos, como #1A1612.");
  }
  const inkContrast = contrastRatio(palette.ink, palette.paper);
  const accentContrast = contrastRatio(palette.accent, palette.paper);
  if (inkContrast < 4.5 || accentContrast < 3) {
    return invalid(
      `El contraste no alcanza. Tinta ${inkContrast.toFixed(2)}:1 (hace falta 4.5). Acento ${accentContrast.toFixed(2)}:1 (hace falta 3).`,
    );
  }

  const type = TYPE_PAIR_SPECS[input.typePair];
  const display = fontStack(type.display_family);
  const textFace = `"${type.text_family}", sans-serif`;
  const price = input.priceLine?.trim() ?? "";
  const nameSize = nameFontSize(name, type.em_width, type.tracking_em);
  const nameTracking = (type.tracking_em * nameSize).toFixed(1);
  const nameWidth =
    name.length * type.em_width * nameSize +
    Math.max(0, name.length - 1) * type.tracking_em * nameSize;
  const ruleHalf = Math.round(Math.min(120, Math.max(52, nameWidth * 0.12)));
  const drawing = symbol
    ? `<g transform="translate(340 80) scale(2)">${symbol}</g>`
    : "";
  const ys = lockupYs(nameSize, place.length > 0, price.length > 0);
  const nameY = symbol ? ys.nameY + 80 : ys.nameY;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080" role="img" aria-label="${esc(name)}">
  <rect width="1080" height="1080" fill="${palette.paper}"/>
  ${drawing}
  <text x="540" y="${nameY}" text-anchor="middle" font-family="${esc(display)}" font-size="${nameSize}" font-weight="700" letter-spacing="${nameTracking}" fill="${palette.ink}">${esc(name)}</text>
  <line x1="${540 - ruleHalf}" y1="${ys.ruleY + (symbol ? 80 : 0)}" x2="${540 + ruleHalf}" y2="${ys.ruleY + (symbol ? 80 : 0)}" stroke="${palette.accent}" stroke-width="1.5"/>
  ${place ? `<text x="540" y="${ys.placeY + (symbol ? 80 : 0)}" text-anchor="middle" font-family="${esc(textFace)}" font-size="22" letter-spacing="${type.place_tracking}" fill="${palette.ink}">${esc(place)}</text>` : ""}
  ${price ? `<text x="540" y="${ys.priceY + (symbol ? 80 : 0)}" text-anchor="middle" font-family="${esc(textFace)}" font-size="26" fill="${palette.accent}">${esc(price)}</text>` : ""}
</svg>`;

  return {
    status: "draft",
    official_logo: false,
    missing_reason: symbol
      ? "El negocio no entregó un SVG. El dibujo es una propuesta, no su logo aprobado."
      : "No hay dibujo. Un ícono geométrico no se inventa. El logo, por ahora, es el nombre.",
    plain_summary: symbol
      ? `${name} en ${type.display_family}, con un dibujo en trazos. No está aprobado.`
      : `${name} en ${type.display_family}. Sin ícono. No está aprobado.`,
    typography: type,
    palette,
    contrast_ink_on_paper: Number(inkContrast.toFixed(2)),
    contrast_accent_on_paper: Number(accentContrast.toFixed(2)),
    svg,
    rejected: REJECTED,
    raster_with:
      "FONTCONFIG_FILE apuntando a src/branding/fonts, luego rsvg-convert -w 1080 logo.svg -o logo.png. Mira el PNG antes de enseñarlo. Si el dibujo parece un ícono, no lo entregues.",
  };
}
