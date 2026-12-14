import fs from "node:fs";
import path from "node:path";
import { buildColorLogo, TypePair } from "./logo-vector.js";
import { calculateContrastRatio, normalizeHexColor } from "./audit.js";

export interface ExportBrandKitInput {
  brandName: string;
  place?: string | null;
  typePair?: TypePair | string;
  paperHex?: string;
  inkHex?: string;
  accentHex?: string;
  priceLine?: string | null;
  symbolSvg?: string | null;
  outputDir?: string | null;
  writeToDisk?: boolean;
}

export interface ExportBrandKitResult {
  status: "ready" | "rejected_contrast_or_spec" | "invalid_output_dir";
  reason: string;
  wcag_fg_bg_ratio: number | null;
  files: {
    logo_svg: string | null;
    logo_mono_svg: string | null;
    tokens_css: string | null;
    brand_guide_md: string | null;
  };
  written_paths: string[];
}

function makeMonochromeSvg(colorSvg: string, inkHex: string, paperHex: string): string {
  return colorSvg
    .replace(new RegExp(inkHex.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "#0F172A")
    .replace(new RegExp(paperHex.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "#FFFFFF");
}

function isSafeOutputDir(targetDir: string): boolean {
  const resolved = path.resolve(targetDir);
  if (
    resolved === "/" ||
    resolved.startsWith("/etc") ||
    resolved.startsWith("/usr") ||
    resolved.startsWith("/bin") ||
    resolved.startsWith("/root")
  ) {
    return false;
  }
  return !targetDir.includes("..");
}

/**
 * Generates a production-ready brand identity kit (primary color SVG, solid monochrome SVG,
 * 60-30-10 WCAG-verified CSS design tokens, and brand guide markdown) using OFL typefaces.
 * Refuses to export low-contrast palettes or unsafe paths (Lote 07, G12).
 */
export function exportBrandProductionKit(
  input: ExportBrandKitInput
): ExportBrandKitResult {
  const paper = normalizeHexColor(input.paperHex ?? "#FAF8F5") ?? "#FAF8F5";
  const ink = normalizeHexColor(input.inkHex ?? "#0F172A") ?? "#0F172A";
  const accent = normalizeHexColor(input.accentHex ?? "#0F766E") ?? "#0F766E";

  const logoDraft = buildColorLogo({
    name: input.brandName,
    place: input.place ?? null,
    typePair: input.typePair ?? "fraunces_source",
    priceLine: input.priceLine ?? null,
    palette: { paper, ink, accent },
    symbolSvg: input.symbolSvg ?? null,
  });

  if (logoDraft.status !== "draft" || !logoDraft.svg || !logoDraft.typography) {
    return {
      status: "rejected_contrast_or_spec",
      reason: logoDraft.missing_reason || "Logo rechazado por especificación o contraste.",
      wcag_fg_bg_ratio: null,
      files: {
        logo_svg: null,
        logo_mono_svg: null,
        tokens_css: null,
        brand_guide_md: null,
      },
      written_paths: [],
    };
  }

  const ratio = calculateContrastRatio(ink, paper);
  const accentRatio = calculateContrastRatio(accent, paper);
  const monoSvg = makeMonochromeSvg(logoDraft.svg, ink, paper);

  const tokensCss = [
    `:root {`,
    `  /* Zokral 60-30-10 WCAG-verified Brand Tokens (${input.brandName}) */`,
    `  --brand-surface-60: ${paper};`,
    `  --brand-ink-30: ${ink};`,
    `  --brand-accent-10: ${accent};`,
    `  --brand-muted: #475569;`,
    `  --brand-border: #CBD5E1;`,
    `  --brand-font-display: "${logoDraft.typography.display_family}", Georgia, serif;`,
    `  --brand-font-body: "${logoDraft.typography.text_family}", system-ui, sans-serif;`,
    `}`,
  ].join("\n");

  const guideMd = [
    `# Kit de Marca — ${input.brandName}`,
    ``,
    `- **Par tipográfico OFL:** \`${logoDraft.typography.display_family}\` + \`${logoDraft.typography.text_family}\` (uso comercial libre bajo SIL OFL 1.1).`,
    `- **Paleta 60-30-10:** Fondo \`${paper}\` · Tinta \`${ink}\` (contraste \`${ratio}:1\`) · Acento \`${accent}\` (contraste \`${accentRatio}:1\`).`,
    `- **Archivos incluidos:** \`logo.svg\`, \`logo-mono.svg\` (1 tinta sobre blanco), \`tokens.css\`.`,
  ].join("\n");

  const written: string[] = [];
  if (input.writeToDisk) {
    const outDir = input.outputDir?.trim() ?? "";
    if (!outDir || !isSafeOutputDir(outDir)) {
      return {
        status: "invalid_output_dir",
        reason: "outputDir inválido o bloqueado por seguridad.",
        wcag_fg_bg_ratio: ratio,
        files: {
          logo_svg: logoDraft.svg,
          logo_mono_svg: monoSvg,
          tokens_css: tokensCss,
          brand_guide_md: guideMd,
        },
        written_paths: [],
      };
    }
    fs.mkdirSync(outDir, { recursive: true });
    const p1 = path.join(outDir, "logo.svg");
    const p2 = path.join(outDir, "logo-mono.svg");
    const p3 = path.join(outDir, "tokens.css");
    const p4 = path.join(outDir, "BRAND_GUIDE.md");
    fs.writeFileSync(p1, logoDraft.svg, "utf8");
    fs.writeFileSync(p2, monoSvg, "utf8");
    fs.writeFileSync(p3, tokensCss, "utf8");
    fs.writeFileSync(p4, guideMd, "utf8");
    written.push(p1, p2, p3, p4);
  }

  return {
    status: "ready",
    reason: "Kit de marca listo para web, WhatsApp y pauta.",
    wcag_fg_bg_ratio: ratio,
    files: {
      logo_svg: logoDraft.svg,
      logo_mono_svg: monoSvg,
      tokens_css: tokensCss,
      brand_guide_md: guideMd,
    },
    written_paths: written,
  };
}
