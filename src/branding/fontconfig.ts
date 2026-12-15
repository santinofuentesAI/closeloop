import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Resolves the bundled OFL fonts directory (`src/branding/fonts`) whether running
 * from TypeScript source (`src/...`) or compiled output (`dist/src/...`).
 */
export function resolveZokralFontsDir(): string {
  const candidates = [
    path.resolve(process.cwd(), "src/branding/fonts"),
    path.resolve(import.meta.dirname, "../branding/fonts"),
    path.resolve(import.meta.dirname, "../../src/branding/fonts"),
    path.resolve(import.meta.dirname, "../../../src/branding/fonts"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir) && fs.existsSync(path.join(dir, "OFL.txt"))) {
      return dir;
    }
  }
  return candidates[0]!;
}

/**
 * Ensures `FONTCONFIG_FILE` points to a generated fontconfig XML including Zokral's
 * bundled OFL fonts so `rsvg-convert` / Pango never silently falls back to system fonts.
 */
export function ensureZokralFontconfig(baseEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const fontsDir = resolveZokralFontsDir();
  if (!fs.existsSync(fontsDir)) {
    return { ...baseEnv };
  }
  const confPath = path.join(os.tmpdir(), "zokral-fonts.conf");
  const escapedDir = fontsDir
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const xml = `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>
  <dir>${escapedDir}</dir>
</fontconfig>
`;
  const prev = fs.existsSync(confPath) ? fs.readFileSync(confPath, "utf8") : "";
  if (prev !== xml) {
    fs.writeFileSync(confPath, xml, "utf8");
  }
  return {
    ...baseEnv,
    FONTCONFIG_FILE: confPath,
  };
}
