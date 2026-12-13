import assert from "node:assert/strict";
import test from "node:test";
import {
  TYPE_PAIR_SPECS,
  TYPE_PAIRS,
  buildColorLogo,
  contrastRatio,
} from "../../src/branding/logo-vector.js";

test("the logo is the name, set in a real family, with no icon", () => {
  const logo = buildColorLogo({
    name: "Lidia's Place",
    place: "Puerto Viejo",
    typePair: "newsreader_source",
    priceLine: null,
    palette: null,
    symbolSvg: null,
  });
  assert.equal(logo.status, "draft");
  assert.equal(logo.official_logo, false);
  assert.match(logo.missing_reason, /ícono geométrico/i);
  assert.match(logo.svg ?? "", /Lidia's Place/);
  assert.match(logo.svg ?? "", /Newsreader/);
  assert.equal(logo.svg?.includes("<circle"), false);
  assert.equal(logo.svg?.includes("Puerto Viejo"), true);
  assert.ok((logo.contrast_ink_on_paper ?? 0) >= 4.5);
  assert.ok(logo.rejected.some((line) => /círculos/i.test(line)));
});

test("a circle seal and a script are refused", () => {
  const seal = buildColorLogo({
    name: "EL CHANTE",
    place: "Liberia",
    typePair: "oswald_source",
    priceLine: null,
    palette: null,
    symbolSvg: `<circle cx="60" cy="60" r="40"/><path d="M10 10 H20"/>`,
  });
  assert.equal(seal.status, "invalid_input");
  assert.equal(seal.svg, null);

  const script = buildColorLogo({
    name: "EL CHANTE",
    place: null,
    typePair: "oswald_source",
    priceLine: null,
    palette: null,
    symbolSvg: `<script>alert(1)</script><path d="M0 0 H10"/>`,
  });
  assert.equal(script.status, "invalid_input");
});

test("ampersand in the name cannot become markup, and a path drawing can sit above it", () => {
  const logo = buildColorLogo({
    name: "Tom & <script>",
    place: null,
    typePair: "fraunces_source",
    priceLine: null,
    palette: null,
    symbolSvg: `<path d="M10 80 C40 10 80 10 110 80" fill="#1A1612"/>`,
  });
  assert.equal(logo.status, "draft");
  assert.match(logo.svg ?? "", /Tom &amp; &lt;script&gt;/);
  assert.equal(logo.svg?.includes("<script>"), false);
  assert.match(logo.svg ?? "", /<path /);
});

test("a price is printed only when the caller supplies the words", () => {
  const withPrice = buildColorLogo({
    name: "DONDE ADRI",
    place: "CARTAGO",
    typePair: "fraunces_source",
    priceLine: "Café negro · 1.500 colones",
    palette: null,
    symbolSvg: null,
  });
  const without = buildColorLogo({
    name: "DONDE ADRI",
    place: "CARTAGO",
    typePair: "fraunces_source",
    priceLine: null,
    palette: null,
    symbolSvg: null,
  });
  assert.match(withPrice.svg ?? "", /1\.500 colones/);
  assert.equal(without.svg?.includes("colones"), false);
  for (const typePair of TYPE_PAIRS) {
    const logo = buildColorLogo({
      name: "PACO ALFARO",
      place: "HEREDIA",
      typePair,
      priceLine: null,
      palette: null,
      symbolSvg: null,
    });
    assert.equal(logo.status, "draft");
  }
});

test("the faces are OFL, so a poster set in them can be sold", () => {
  for (const id of TYPE_PAIRS) {
    assert.equal(TYPE_PAIR_SPECS[id].commercial_use, true);
    assert.equal(TYPE_PAIR_SPECS[id].license, "SIL Open Font License 1.1");
  }
  const soda = buildColorLogo({
    name: "EL CHANTE",
    place: "LIBERIA",
    typePair: "oswald_source",
    priceLine: null,
    palette: null,
    symbolSvg: null,
  });
  const bakery = buildColorLogo({
    name: "DONDE ADRI",
    place: "CARTAGO",
    typePair: "fraunces_source",
    priceLine: null,
    palette: null,
    symbolSvg: null,
  });
  const tracking = (svg: string | null) =>
    Number(svg?.match(/letter-spacing="([^"]+)"/)?.[1]);
  assert.ok(tracking(soda.svg) < 0);
  assert.ok(tracking(bakery.svg) > 0);
  assert.ok(Number(soda.svg?.match(/font-size="(\d+)"/)?.[1]) > Number(bakery.svg?.match(/font-size="(\d+)"/)?.[1]));
});

test("white on white is refused", () => {
  const washed = buildColorLogo({
    name: "PACO",
    place: null,
    typePair: "source_serif_source",
    priceLine: null,
    palette: { paper: "#FFFFFF", ink: "#FFFFFF", accent: "#FFFFFF" },
    symbolSvg: null,
  });
  assert.equal(washed.status, "invalid_input");
  assert.ok(contrastRatio("#000000", "#FFFFFF") > 20);
});
