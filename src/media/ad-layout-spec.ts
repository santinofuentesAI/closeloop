export interface AdLayoutSpecInput {
  productName: string;
  whoBuys: string;
  priceMinor: number | null;
  currencyName: string;
  proofYouCanShow: string | null;
}

export interface AdLayoutSpec {
  status: "draft" | "invalid_input";
  ready_to_publish: false;
  plain_summary: string;
  production_path: string;
  scene_prompt: string;
  overlay: {
    headline: string;
    price_line: string | null;
    proof_line: string | null;
    logo_slot: "top_left";
    cta: string;
  };
  sizes: Array<{ name: string; width: number; height: number }>;
  forbidden_in_the_image: string[];
}

/**
 * Two-step ad draft: the picture has no letters, and the words sit in fixed slots.
 * That is the Satori idea (text drawn by code, not by the image model).
 * Publishing stays closed. A layout is not a customer.
 */
export function buildAdLayoutSpec(input: AdLayoutSpecInput): AdLayoutSpec {
  const product = input.productName.trim();
  const who = input.whoBuys.trim();
  if (!product || !who) {
    return {
      status: "invalid_input",
      ready_to_publish: false,
      plain_summary: "Falta qué vendes o a quién. Sin eso no hay anuncio.",
      production_path: "Ninguno.",
      scene_prompt: "",
      overlay: {
        headline: "",
        price_line: null,
        proof_line: null,
        logo_slot: "top_left",
        cta: "",
      },
      sizes: [],
      forbidden_in_the_image: [],
    };
  }

  const priceLine =
    input.priceMinor === null
      ? null
      : `${Math.round(input.priceMinor / 100).toLocaleString("es-CR")} ${input.currencyName}`.trim();

  return {
    status: "draft",
    ready_to_publish: false,
    plain_summary: priceLine
      ? `Borrador para ${product}. El precio va en una capa aparte, no dentro de la foto. Esto no se publica desde aquí.`
      : `Borrador para ${product}. Como no hay precio, el anuncio no lo inventa. Esto no se publica desde aquí.`,
    production_path:
      "Primero una foto del producto sin letras. Después el título, el logo y el precio se dibujan encima con código (el enfoque de Satori). CloseLoop no llama a un generador de imágenes.",
    scene_prompt: `Fotografía de estudio de ${product}, luz pareja, fondo simple, producto reconocible. Sin texto, sin logo, sin precio, sin marca de agua.`,
    overlay: {
      headline: `${product} para ${who}`,
      price_line: priceLine,
      proof_line: input.proofYouCanShow?.trim() ? input.proofYouCanShow.trim() : null,
      logo_slot: "top_left",
      cta: "Ver precio y cómo encargarlo",
    },
    sizes: [
      { name: "feed_cuadrado", width: 1080, height: 1080 },
      { name: "feed_vertical", width: 1080, height: 1350 },
      { name: "historia", width: 1080, height: 1920 },
    ],
    forbidden_in_the_image: [
      "letras generadas por el modelo de imagen",
      "precio inventado",
      "cifra de clientes o de ventas",
      "pedir el precio por mensaje privado",
    ],
  };
}
