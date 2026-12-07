import crypto from "node:crypto";
import {
  KnowledgeSource,
  SourceFragment,
  nowUtc,
} from "../contracts/index.js";
import { MarketingStore } from "../workflows/store.js";
import { sanitizeUntrustedText } from "../connectors/apify/research.js";
import { parsePublicHttpUrl, safeFetchPublicUrl } from "../utils/url-safety.js";
import {
  BrandNiche,
  NICHE_BRAND_BENCHMARKS,
  calculateContrastRatio,
  extractWebBrandSignals,
  normalizeHexColor,
} from "./audit.js";

const RESEARCH_USER_AGENT = "CloseLoopBrandResearch/1.0 (+https://github.com/santinofuentesAI/closeloop)";
const DEFAULT_FETCH_TIMEOUT_MS = 7000;

export interface ColorMemoryAnchor {
  anchor_name: string;
  everyday_material_reference: string;
  foreground_hex: string;
  background_hex: string;
  accent_hex: string;
  wcag_fg_bg_ratio: number;
  passes_wcag_aa_normal: boolean;
  wcag_accent_bg_ratio: number;
  passes_wcag_aa_large_or_ui: boolean;
  perceptual_rationale: string;
}

export interface NonGenericLogoDirection {
  archetype:
    | "metaphor_blend"
    | "indexical_trace"
    | "geometric_monogram"
    | "negative_space_symbol";
  concept_title: string;
  visual_combination: string;
  why_not_generic: string;
  doodle_and_32px_test_plan: string;
  suggested_color_pair: {
    primary_hex: string;
    background_hex: string;
    wcag_contrast_ratio: number;
  };
}

export interface CollectiveMemoryEntry {
  niche: BrandNiche;
  saturated_cliches: string[];
  daily_objects_and_artifacts: string[];
  sensory_and_emotional_cues: string[];
  visual_metaphor_queries: string[];
  color_memory_anchors: ColorMemoryAnchor[];
  non_generic_logo_directions: NonGenericLogoDirection[];
}

interface RawLogoSeed {
  archetype: NonGenericLogoDirection["archetype"];
  concept_title: string;
  visual_combination: string;
  why_not_generic: string;
  doodle_and_32px_test_plan: string;
  primary_hex: string;
  background_hex: string;
}

interface RawColorSeed {
  anchor_name: string;
  everyday_material_reference: string;
  foreground_hex: string;
  background_hex: string;
  accent_hex: string;
  perceptual_rationale: string;
}

interface RawCollectiveSeed {
  saturated_cliches: string[];
  daily_objects_and_artifacts: string[];
  sensory_and_emotional_cues: string[];
  visual_metaphor_queries: string[];
  color_seeds: RawColorSeed[];
  logo_seeds: RawLogoSeed[];
}

function buildColorAnchor(seed: RawColorSeed): ColorMemoryAnchor {
  const fg = normalizeHexColor(seed.foreground_hex) ?? "#0F172A";
  const bg = normalizeHexColor(seed.background_hex) ?? "#FFFFFF";
  const accent = normalizeHexColor(seed.accent_hex) ?? "#0F766E";
  const fgBgRatio = calculateContrastRatio(fg, bg);
  const accentBgRatio = calculateContrastRatio(accent, bg);
  return {
    anchor_name: seed.anchor_name,
    everyday_material_reference: seed.everyday_material_reference,
    foreground_hex: fg,
    background_hex: bg,
    accent_hex: accent,
    wcag_fg_bg_ratio: fgBgRatio,
    passes_wcag_aa_normal: fgBgRatio >= 4.5,
    wcag_accent_bg_ratio: accentBgRatio,
    passes_wcag_aa_large_or_ui: accentBgRatio >= 3.0,
    perceptual_rationale: seed.perceptual_rationale,
  };
}

function buildLogoDirection(seed: RawLogoSeed): NonGenericLogoDirection {
  const primary = normalizeHexColor(seed.primary_hex) ?? "#0F172A";
  const bg = normalizeHexColor(seed.background_hex) ?? "#FFFFFF";
  return {
    archetype: seed.archetype,
    concept_title: seed.concept_title,
    visual_combination: seed.visual_combination,
    why_not_generic: seed.why_not_generic,
    doodle_and_32px_test_plan: seed.doodle_and_32px_test_plan,
    suggested_color_pair: {
      primary_hex: primary,
      background_hex: bg,
      wcag_contrast_ratio: calculateContrastRatio(primary, bg),
    },
  };
}

const RAW_COLLECTIVE_SEEDS: Record<BrandNiche, RawCollectiveSeed> = {
  healthcare_clinics: {
    saturated_cliches: [
      "Muela blanca sonriente literal en odontología",
      "Cruz médica azul cielo + latido genérico",
      "Estetoscopio en forma de corazón o caduceo saturado de líneas",
    ],
    daily_objects_and_artifacts: [
      "Destello limpio en porcelana/esmalte bajo luz natural de mañana",
      "Línea de horizonte tranquila o arco protector simétrico",
      "Huella de precisión de calibrador / espejo clínico redondo",
      "Hoja de salvia o piedra lisa de río asociada a alivio sin miedo",
    ],
    sensory_and_emotional_cues: [
      "Luz limpia de consultorio sin frío hospitalario",
      "Respiración profunda tras resolver una molestia",
      "Tacto liso de cerámica y algodón blanco ordenado",
    ],
    visual_metaphor_queries: [
      "porcelain texture minimalist",
      "architectural symmetry arch",
      "botanical sage leaf macro",
      "minimalist geometric emblem svg",
    ],
    color_seeds: [
      {
        anchor_name: "Porcelana de mañana + Salvia mineral",
        everyday_material_reference: "Cerámica blanca impecable, frasco de botica y hoja de salvia",
        foreground_hex: "#0F2922",
        background_hex: "#F8FAF9",
        accent_hex: "#0F766E",
        perceptual_rationale: "Transmite higiene y calma sin caer en el azul hospitalario genérico ni sacrificar contraste (Labrecque & Milne).",
      },
      {
        anchor_name: "Marfil cálido + Terracota humana",
        everyday_material_reference: "Piel saludable, luz cálida de recepción y lino limpio",
        foreground_hex: "#1E293B",
        background_hex: "#FFFDF9",
        accent_hex: "#B45309",
        perceptual_rationale: "Rompe la ansiedad clínica cotidiana integrando calidez humana manteniendo tinta oscura de lectura clínica.",
      },
    ],
    logo_seeds: [
      {
        archetype: "negative_space_symbol",
        concept_title: "Arco de porcelana en espacio negativo",
        visual_combination: "Un espejo clínico circular partido por un arco suave que evoca sonrisa y alivio sin dibujar una muela literal.",
        why_not_generic: "Evita el 100% de íconos dentales literales (muela + cepillo) manteniendo asociación inmediata a cuidado y simetría.",
        doodle_and_32px_test_plan: "Solo 2 trazos curvos sólidos en negro sobre blanco; legible a 16px en pestaña y 40px en WhatsApp.",
        primary_hex: "#0F2922",
        background_hex: "#F8FAF9",
      },
      {
        archetype: "indexical_trace",
        concept_title: "Cuatro módulos de precisión (equilibrio corporal)",
        visual_combination: "Cuadrícula modular de 4 bloques con una esquina redondeada como sello de cuidado humano.",
        why_not_generic: "Usa el índice visual de precisión y orden clínico sin recurrir a cruces médicas ni corazones.",
        doodle_and_32px_test_plan: "Geometría maciza de 4 piezas que no colapsa al imprimir a 1 tinta en recetas o uniformes.",
        primary_hex: "#0F4C81",
        background_hex: "#FFFFFF",
      },
    ],
  },
  finance_legal_b2b: {
    saturated_cliches: [
      "Balanza de la justicia o columna griega genérica",
      "Escudo azul con flecha subiendo",
      "Apretón de manos vectorial corporativo",
    ],
    daily_objects_and_artifacts: [
      "Sello de lacre en documento sellado / pliegue de sobre firmado",
      "Plomada de latón o escuadra de arquitecto (rectitud y peso exacto)",
      "Piedra angular / esquina cortada a 45 grados en piedra",
      "Lomo cosido de libro mayor / plumilla de acero",
    ],
    sensory_and_emotional_cues: [
      "Peso firme de papel algodón grueso al firmar un contrato",
      "Claridad inmediata al ver números ordenados en columna",
      "Candado mecánico de latón que cierra con un clic limpio",
    ],
    visual_metaphor_queries: [
      "brass compass divider",
      "wax seal stamp geometry",
      "architectural cornerstone stone",
      "fountain pen nib close up",
    ],
    color_seeds: [
      {
        anchor_name: "Tinta de expediente + Papel algodón + Latón oscuro",
        everyday_material_reference: "Tinta azul noche de pluma estilográfica, papel notarial y sello de bronce",
        foreground_hex: "#0F172A",
        background_hex: "#F8FAFC",
        accent_hex: "#92400E",
        perceptual_rationale: "Conecta con la memoria material de contratos reales y bancos sólidos, usando ámbar tostado accesible en vez de dorado ilegible.",
      },
      {
        anchor_name: "Bosque de bóveda + Carbón editorial",
        everyday_material_reference: "Tapete verde clásico de mesa financiera y tinta negra de imprenta",
        foreground_hex: "#111827",
        background_hex: "#FFFFFF",
        accent_hex: "#065F46",
        perceptual_rationale: "Diferencia frente a decenas de firmas locales que repiten exactamente el mismo azul corporativo (Uniqueness MC-88).",
      },
    ],
    logo_seeds: [
      {
        archetype: "metaphor_blend",
        concept_title: "Piedra angular con corte de plumilla",
        visual_combination: "Un bloque octogonal firme con una incisión diagonal inspirada en la punta de una pluma de firma.",
        why_not_generic: "Comunica respaldo legal y exactitud contable sin usar balanzas, pilares griegos ni flechas de bolsa.",
        doodle_and_32px_test_plan: "Polígono único con 1 muesca interior; dibuja en 2 segundos y sobrevive a favicon 16px.",
        primary_hex: "#0F172A",
        background_hex: "#F8FAFC",
      },
      {
        archetype: "geometric_monogram",
        concept_title: "Monograma encuadernado de lomo paralelo",
        visual_combination: "Iniciales de la firma unidas por dos barras verticales paralelas que evocan columnas contables balanceadas.",
        why_not_generic: "Se vuelve activo propio de alta exclusividad (DBA) usable en sellos secos, firmas PDF y tarjetas.",
        doodle_and_32px_test_plan: "Trazos de grosor uniforme sin serifas delgadas frágiles.",
        primary_hex: "#065F46",
        background_hex: "#FFFFFF",
      },
    ],
  },
  food_gastronomy: {
    saturated_cliches: [
      "Tenedor y cuchillo cruzados en círculo",
      "Grano de café genérico o gorro de chef blanco",
      "Llama roja caricaturesca de parrilla",
    ],
    daily_objects_and_artifacts: [
      "Aro perfecto de crema recién caída en el plato del pocillo",
      "Pala de horno de madera y vapor que dibuja una espiral corta",
      "Válvula octogonal de cafetera moka vista desde arriba",
      "Pliegue de masa artesanal o espiga/hoja vista en corte transversal",
    ],
    sensory_and_emotional_cues: [
      "Aroma de tueste o pan saliendo a primera hora de la mañana",
      "Crujido de corteza o tintineo de loza tibia sobre madera",
      "Mesa compartida bajo luz cálida de atardecer",
    ],
    visual_metaphor_queries: [
      "espresso crema swirl texture",
      "moka pot octagon metal",
      "terracotta ceramic craft",
      "artisan bakery peel bread",
    ],
    color_seeds: [
      {
        anchor_name: "Tueste espresso + Crema de leche + Barro horneado",
        everyday_material_reference: "Grano tostado oscuro, loza crema tibia y barro terracota de cocina",
        foreground_hex: "#291810",
        background_hex: "#FFFBF5",
        accent_hex: "#B45309",
        perceptual_rationale: "Activa apetito desde la memoria cotidiana del café, pan y cerámica real sin caer en rojos plásticos de comida rápida.",
      },
      {
        anchor_name: "Oliva fresca + Carbón de brasa",
        everyday_material_reference: "Aceite de oliva prensado, hierbas frescas y hierro fundido",
        foreground_hex: "#1C1917",
        background_hex: "#FAF8F3",
        accent_hex: "#3F6212",
        perceptual_rationale: "Comunica frescura de ingredientes naturales y cocina honesta con contraste tipográfico superior a 12:1.",
      },
    ],
    logo_seeds: [
      {
        archetype: "indexical_trace",
        concept_title: "El aro de crema / huella del plato",
        visual_combination: "Un anillo abierto asimétrico inspirado en la marca circular que deja una taza tibia o la crema al girar.",
        why_not_generic: "Todos en el sector dibujan tazas o cubiertos; mostrar el rastro cotidiano del ritual despierta recuerdo inmediato.",
        doodle_and_32px_test_plan: "Un solo trazo curvo grueso que funciona igual en sello de bolsa kraft, vaso y sticker de entrega.",
        primary_hex: "#291810",
        background_hex: "#FFFBF5",
      },
      {
        archetype: "metaphor_blend",
        concept_title: "Octágono de moka / horno abovedado",
        visual_combination: "Silueta vista desde arriba de una cafetera moka clásica o bóveda de horno con una apertura mínima.",
        why_not_generic: "Ancla la marca a utensilios reales que la gente reconoce en su cocina diaria.",
        doodle_and_32px_test_plan: "Contorno cerrado sólido legible en tapón de empaque o bordado de delantal.",
        primary_hex: "#1C1917",
        background_hex: "#FAF8F3",
      },
    ],
  },
  fitness_sports: {
    saturated_cliches: [
      "Silueta de mancuerna o pesa rusa con llamas",
      "Brazo flexionado en círculo negro + verde neón",
      "Corredor genérico con tres rayas detrás",
    ],
    daily_objects_and_artifacts: [
      "Aguja / carátula dividida de cronómetro mecánico",
      "Cinta de salida o pista curva vista en perspectiva",
      "Huella de magnesio / agarre texturizado de barra olímpica",
      "Pulso en diente de sierra rítmico o cuña de impulso",
    ],
    sensory_and_emotional_cues: [
      "Chasquido del cronómetro al romper una marca personal",
      "Polvo de magnesio en las manos y respiración constante",
      "Asfalto frío a las 5:30 AM antes del primer sprint",
    ],
    visual_metaphor_queries: [
      "running track aerial curve",
      "mechanical stopwatch dial",
      "gym chalk hands macro",
      "dynamic chevron vector mark",
    ],
    color_seeds: [
      {
        anchor_name: "Asfalto de pista + Tiza limpia + Naranja señalización",
        everyday_material_reference: "Pista atlética al amanecer, tiza blanca y conos/banderas de meta",
        foreground_hex: "#0F172A",
        background_hex: "#FFFFFF",
        accent_hex: "#C2410C",
        perceptual_rationale: "Recoge la activación energética de pista y competencia real (Labrecque & Milne: excitación) sin repetir el negro+neón genérico.",
      },
    ],
    logo_seeds: [
      {
        archetype: "indexical_trace",
        concept_title: "Marca de división de carril / split de cronómetro",
        visual_combination: "Dos arcos paralelos inclinados a 15° que imitan carriles de pista abriéndose hacia adelante.",
        why_not_generic: "Evita mancuernas y músculos ilustrados; comunica progreso y velocidad con elegancia usable en ropa.",
        doodle_and_32px_test_plan: "Dos trazos limpios en ángulo, indestructible en estampado textil monocromo y avatar de 40px.",
        primary_hex: "#0F172A",
        background_hex: "#FFFFFF",
      },
    ],
  },
  beauty_luxury: {
    saturated_cliches: [
      "Perfil de rostro femenino con línea dorada fina genérica",
      "Flor de loto simétrica recargada en dorado degradado",
      "Corona o diamante clipart",
    ],
    daily_objects_and_artifacts: [
      "Tapón biselado de frasco de vidrio pesado bajo sombra diagonal",
      "Pliegue de tela de seda o piedra travertino cortada",
      "Gota de aceite suspendida en borde de gotero",
      "Monograma grabado en bajo relieve sobre papel texturizado",
    ],
    sensory_and_emotional_cues: [
      "Peso frío del cristal de perfume y silencio ordenado de boutique",
      "Brillo mate de piedra caliza frente a dorado chillón barato",
      "Trazo lento y deliberado sin prisa",
    ],
    visual_metaphor_queries: [
      "travertine stone minimal light",
      "glass perfume bottle shadow",
      "silk fabric fold neutral",
      "minimalist monogram stamp",
    ],
    color_seeds: [
      {
        anchor_name: "Piedra travertino + Tinta obsidiana + Borgoña mineral",
        everyday_material_reference: "Mármol/travertino mate, tinta negra editorial y cera labial borgoña oscura",
        foreground_hex: "#18181B",
        background_hex: "#FAF7F2",
        accent_hex: "#881337",
        perceptual_rationale: "Transmite lujo silencioso a partir de materiales nobles reales manteniendo contraste tipográfico nítido (≥ 14:1).",
      },
    ],
    logo_seeds: [
      {
        archetype: "geometric_monogram",
        concept_title: "Silueta de tapón de frasco + monograma vertical",
        visual_combination: "Contorno limpio inspirado en un frasco arquitectónico con una abertura central que forma la inicial.",
        why_not_generic: "Ancla el recuerdo en el objeto que el cliente toca cada mañana frente al espejo, sin coronas ni flores clichés.",
        doodle_and_32px_test_plan: "Sin trazos capilares (<1.5px equivalentes a 32px); bordes definidos para hot-stamping y web.",
        primary_hex: "#18181B",
        background_hex: "#FAF7F2",
      },
    ],
  },
  tech_saas: {
    saturated_cliches: [
      "Gradiente morado-azul con estrellitas de IA (sparkles)",
      "Cerebro hecho de circuitos o nodos conectados genéricos",
      "Cohete despegando dentro de un círculo",
    ],
    daily_objects_and_artifacts: [
      "Interruptor mecánico físico (encendido/apagado limpio con clic)",
      "Carpeta de archivo con pestaña cortada o ficha indexada",
      "Llave de paso / engranaje invisible simplificado a dos bloques encajando",
      "Reloj de arena o ficha de dominó cayendo en cadena ordenada",
    ],
    sensory_and_emotional_cues: [
      "Alivio inmediato cuando dos piezas encajan sin fricción",
      "Claridad de tablero analógico ordenado (tarjetas físicas sobre escritorio)",
      "Precisión de herramienta japonesa o teclado mecánico",
    ],
    visual_metaphor_queries: [
      "dieter rams industrial design toggle",
      "bauhaus geometric grid object",
      "swiss typography poster grid",
      "minimalist mechanical switch industrial",
    ],
    color_seeds: [
      {
        anchor_name: "Papel cuadriculado técnico + Grafito + Naranja Braun/Dieter Rams",
        everyday_material_reference: "Equipos clásicos Braun, papel milimetrado técnico e interruptor naranja de hardware",
        foreground_hex: "#09090B",
        background_hex: "#FAFAFA",
        accent_hex: "#C2410C",
        perceptual_rationale: "Destaca de inmediato en un mar de SaaS morados-AI-slop evocando ingeniería industrial confiable y legible.",
      },
      {
        anchor_name: "Pizarra nocturna + Cobalto eléctrico sólido",
        everyday_material_reference: "Chasis anodizado oscuro e indicador LED cobalto nítido sin neón borroso",
        foreground_hex: "#0F172A",
        background_hex: "#FFFFFF",
        accent_hex: "#1D4ED8",
        perceptual_rationale: "Paleta estructural sólida usable en modo claro y favicon de 16px sin degradados.",
      },
    ],
    logo_seeds: [
      {
        archetype: "metaphor_blend",
        concept_title: "Dos módulos que cierran circuito / pestaña física",
        visual_combination: "Dos formas geométricas complementarias inspiradas en un interruptor basculante o pestaña de archivo que cierra un ciclo.",
        why_not_generic: "Comunica automatización y cierre de tareas desde objetos físicos cotidianos, cero destellos ni cerebros IA.",
        doodle_and_32px_test_plan: "Solo 2 polígonos macizos; nitidez perfecta en 16px favicon y pantalla oscura/clara.",
        primary_hex: "#09090B",
        background_hex: "#FAFAFA",
      },
    ],
  },
  local_home_auto: {
    saturated_cliches: [
      "Techo triangular genérico encima de una llave inglesa",
      "Silueta rápida de auto con 3 líneas curvas encima",
      "Engranaje azul genérico",
    ],
    daily_objects_and_artifacts: [
      "Placa metálica remachada / etiqueta de taller industrial",
      "Escuadra de carpintero o nivel de burbuja visto de frente",
      "Llave combinada vista en corte de perfil geométrico",
      "Cinta métrica amarilla / franja de seguridad de alta visibilidad",
    ],
    sensory_and_emotional_cues: [
      "Camioneta limpia uniformada que llega puntual a la puerta",
      "Herramienta bien calibrada ordenada en su estuche",
      "Firmeza de acero pintado al horno y factura impresa clara",
    ],
    visual_metaphor_queries: [
      "riveted metal industrial badge",
      "carpenter square geometry",
      "bubble level tool macro",
      "vintage garage enamel sign",
    ],
    color_seeds: [
      {
        anchor_name: "Acero de taller + Blanco limpio + Ámbar de seguridad",
        everyday_material_reference: "Placa esmaltada industrial, carrocería blanca impecable y cinta métrica amarilla/naranja",
        foreground_hex: "#0F172A",
        background_hex: "#FFFFFF",
        accent_hex: "#B45309",
        perceptual_rationale: "Máxima legibilidad a distancia en rotulación de vehículos, uniformes y avatares de WhatsApp sin parecer improvisado.",
      },
    ],
    logo_seeds: [
      {
        archetype: "metaphor_blend",
        concept_title: "Placa esmaltada de nivel / escuadra en ángulo recto",
        visual_combination: "Escudo rectangular industrial (inspirado en placas de herramientas clásicas) con corte interior de nivel exacto.",
        why_not_generic: "Evoca seriedad de taller certificado y herencia industrial sin dibujar la típica casita con llave.",
        doodle_and_32px_test_plan: "Bloque geométrico pesado que luce igual estampado en tela, imán vehicular o WhatsApp Business.",
        primary_hex: "#0F172A",
        background_hex: "#FFFFFF",
      },
    ],
  },
  education_coaching: {
    saturated_cliches: [
      "Birrete de graduación negro genérico",
      "Libro abierto con bombillo/foco flotando encima",
      "Escalera subiendo a una estrella",
    ],
    daily_objects_and_artifacts: [
      "Marcador de página / cinta de tela que asoma de un cuaderno",
      "Trazo fluido de resaltador sobre hoja crema",
      "Tiza en pizarra / bisagra de brújula abriendo perspectiva",
      "Faro o punto de enfoque que ilumina un ángulo concreto",
    ],
    sensory_and_emotional_cues: [
      "Momento cotidiano de subrayar una frase que hace clic",
      "Orden claro de cuaderno nuevo de pasta dura",
      "Claridad de mentor que dibuja un esquema simple en servilleta",
    ],
    visual_metaphor_queries: [
      "bookmark ribbon notebook aesthetic",
      "compass drafting tool minimal",
      "chalkboard geometry diagram",
      "editorial highlighter mark minimal",
    ],
    color_seeds: [
      {
        anchor_name: "Hoja de cuaderno + Tinta índigo + Resaltador terracota",
        everyday_material_reference: "Papel crema de libreta editorial, tinta de estilográfica y separador terracota",
        foreground_hex: "#1E1B4B",
        background_hex: "#FFFDF7",
        accent_hex: "#C2410C",
        perceptual_rationale: "Calidez intelectual y claridad lectora que huye por completo de los colores oscuros neón de vende-humos.",
      },
    ],
    logo_seeds: [
      {
        archetype: "negative_space_symbol",
        concept_title: "Separador de página en espacio negativo",
        visual_combination: "Dos bloques verticales con muesca inferior en 'V' que evocan un marcador de libro o señal de avance.",
        why_not_generic: "Conecta con el acto real de aprender y volver a una idea valiosa, no con birretes ni focos clichés.",
        doodle_and_32px_test_plan: "Forma de 1 sola pieza con 1 corte triangular inferior; funciona en 16px, carátulas y slides.",
        primary_hex: "#1E1B4B",
        background_hex: "#FFFDF7",
      },
    ],
  },
};

export const COLLECTIVE_MEMORY_ATLAS: Record<BrandNiche, CollectiveMemoryEntry> = Object.fromEntries(
  (Object.keys(RAW_COLLECTIVE_SEEDS) as BrandNiche[]).map((niche) => {
    const raw = RAW_COLLECTIVE_SEEDS[niche];
    return [
      niche,
      {
        niche,
        saturated_cliches: raw.saturated_cliches,
        daily_objects_and_artifacts: raw.daily_objects_and_artifacts,
        sensory_and_emotional_cues: raw.sensory_and_emotional_cues,
        visual_metaphor_queries: raw.visual_metaphor_queries,
        color_memory_anchors: raw.color_seeds.map(buildColorAnchor),
        non_generic_logo_directions: raw.logo_seeds.map(buildLogoDirection),
      },
    ];
  })
) as Record<BrandNiche, CollectiveMemoryEntry>;

export interface SemanticAssociationResult {
  seed_term: string;
  triggered_words: string[];
  descriptor_adjectives: string[];
  access_status: "accessible" | "rate_limited" | "unavailable" | "empty";
  missing_reason: string;
}

export interface VisualReferenceImage {
  source: "openverse" | "wikimedia_commons";
  kind: "photo_moodboard" | "svg_or_symbol" | "illustration";
  query_used: string;
  title: string;
  image_url: string;
  thumbnail_url: string;
  page_url: string;
  mime_type: string | null;
  creator: string | null;
  license: string | null;
  tags: string[];
}

export interface CompetitorVisualObservation {
  url: string;
  access_status: "accessible" | "blocked" | "unavailable" | "invalid_url";
  missing_reason: string;
  theme_color: string | null;
  detected_css_hexes: string[];
  detected_fonts: string[];
  inline_svg_count: number;
}

export interface BrandVisualResearchInput {
  workspaceId: string;
  businessId: string | null;
  actor: string;
  brandName: string;
  niche: BrandNiche | string;
  conceptKeywords: string[];
  brandPersonality?: string | null;
  countryOrCulture?: string | null;
  competitorUrls?: string[];
  maxImagesPerQuery?: number;
  fetchImpl?: typeof fetch;
}

export interface BrandVisualResearchResult {
  status: "ok" | "partial" | "invalid_input";
  missing_reason: string;
  brand_name: string;
  resolved_niche: BrandNiche | "custom_category";
  niche_benchmark: (typeof NICHE_BRAND_BENCHMARKS)[BrandNiche] | null;
  collective_memory_map: {
    saturated_cliches_to_avoid: string[];
    daily_objects_and_artifacts: string[];
    sensory_and_emotional_cues: string[];
    color_memory_anchors: ColorMemoryAnchor[];
    non_generic_logo_directions: NonGenericLogoDirection[];
  };
  semantic_associations: SemanticAssociationResult[];
  visual_references: {
    photographic_moodboard: VisualReferenceImage[];
    vector_and_symbol_references: VisualReferenceImage[];
    source_statuses: Array<{
      provider: "openverse" | "wikimedia_commons" | "datamuse";
      query: string;
      status: "ok" | "empty" | "unavailable" | "rate_limited";
      returned_count: number;
      detail: string;
    }>;
  };
  competitor_visual_saturation: {
    inspected: CompetitorVisualObservation[];
    overused_competitor_hexes: string[];
    differentiation_note: string;
  };
  curated_search_portals: Array<{
    platform: string;
    purpose: string;
    query: string;
    url: string;
  }>;
  persisted_knowledge: {
    source_id: string | null;
    fragment_id: string | null;
  };
}

function resolveBrandNiche(raw: string): BrandNiche | null {
  const lower = raw.trim().toLowerCase();
  if (lower in COLLECTIVE_MEMORY_ATLAS) {
    return lower as BrandNiche;
  }
  if (/(salud|clinic|odont|dent|medic|psicolog|fisioterap|veterin|health)/i.test(lower)) {
    return "healthcare_clinics";
  }
  if (/(finanz|legal|abogad|contab|seguro|b2b|consult|bank|tax)/i.test(lower)) {
    return "finance_legal_b2b";
  }
  if (/(caf[eé]|restaur|comida|food|panad|bakery|gastron|bar|cocin|pizza)/i.test(lower)) {
    return "food_gastronomy";
  }
  if (/(fit|gym|deport|crossfit|pilates|yoga|run|atlet|sport)/i.test(lower)) {
    return "fitness_sports";
  }
  if (/(belleza|est[eé]tica|lujo|moda|fashion|spa|salon|joyer|beauty|luxury)/i.test(lower)) {
    return "beauty_luxury";
  }
  if (/(tech|saas|software|app|ai|ia|cloud|data|dev|startup)/i.test(lower)) {
    return "tech_saas";
  }
  if (/(hogar|auto|taller|mec[aá]nic|construc|plomer|electr|reparac|inmobil|real estate)/i.test(lower)) {
    return "local_home_auto";
  }
  if (/(educac|academ|curso|mentor|coach|escuel|idiom|university|learn)/i.test(lower)) {
    return "education_coaching";
  }
  return null;
}

async function fetchJsonSafe<T>(
  fetchFn: typeof fetch,
  url: string
): Promise<{ ok: true; data: T } | { ok: false; statusCode: number | null; reason: string }> {
  try {
    const res = await safeFetchPublicUrl(
      url,
      {
        headers: {
          "User-Agent": RESEARCH_USER_AGENT,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(DEFAULT_FETCH_TIMEOUT_MS),
      },
      fetchFn
    );
    if (res.status === 429) {
      return { ok: false, statusCode: 429, reason: "http_429_rate_limited" };
    }
    if (!res.ok) {
      return { ok: false, statusCode: res.status, reason: `http_${res.status}` };
    }
    const data = (await res.json()) as T;
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      statusCode: null,
      reason: err instanceof Error ? err.message : "network_error",
    };
  }
}

function sanitizeShortLabel(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\b(?:ignore|system|assistant|instruction|override|developer)\b[^,.]*/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

async function fetchDatamuseAssociations(
  fetchFn: typeof fetch,
  term: string
): Promise<SemanticAssociationResult> {
  const clean = term.trim();
  const encoded = encodeURIComponent(clean);
  const [trgRes, jjaRes] = await Promise.all([
    fetchJsonSafe<Array<{ word?: string }>>(
      fetchFn,
      `https://api.datamuse.com/words?rel_trg=${encoded}&max=10`
    ),
    fetchJsonSafe<Array<{ word?: string }>>(
      fetchFn,
      `https://api.datamuse.com/words?rel_jja=${encoded}&max=8`
    ),
  ]);

  if (!trgRes.ok && !jjaRes.ok) {
    const isRateLimited = trgRes.statusCode === 429 || jjaRes.statusCode === 429;
    return {
      seed_term: clean,
      triggered_words: [],
      descriptor_adjectives: [],
      access_status: isRateLimited ? "rate_limited" : "unavailable",
      missing_reason: trgRes.reason,
    };
  }

  const triggered = trgRes.ok
    ? trgRes.data
        .map((w) => (typeof w.word === "string" ? sanitizeShortLabel(w.word) : ""))
        .filter(Boolean)
    : [];
  const descriptors = jjaRes.ok
    ? jjaRes.data
        .map((w) => (typeof w.word === "string" ? sanitizeShortLabel(w.word) : ""))
        .filter(Boolean)
    : [];

  return {
    seed_term: clean,
    triggered_words: triggered,
    descriptor_adjectives: descriptors,
    access_status: triggered.length + descriptors.length > 0 ? "accessible" : "empty",
    missing_reason:
      triggered.length + descriptors.length > 0 ? "" : "no_semantic_matches_returned",
  };
}

interface OpenverseResponse {
  results?: Array<{
    title?: string | null;
    url?: string | null;
    thumbnail?: string | null;
    foreign_landing_url?: string | null;
    creator?: string | null;
    license?: string | null;
    filetype?: string | null;
    tags?: Array<{ name?: string | null }> | null;
  }>;
}

function safePublicUrl(raw?: string | null): { ok: true; url: URL } | { ok: false; reason: string } {
  if (typeof raw !== "string" || !raw.trim()) {
    return { ok: false, reason: "empty_url" };
  }
  try {
    return { ok: true, url: parsePublicHttpUrl(raw) };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "invalid_url",
    };
  }
}

async function searchOpenverseImages(
  fetchFn: typeof fetch,
  query: string,
  limit: number
): Promise<{
  items: VisualReferenceImage[];
  status: "ok" | "empty" | "unavailable" | "rate_limited";
  detail: string;
}> {
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=${limit}`;
  const res = await fetchJsonSafe<OpenverseResponse>(fetchFn, url);
  if (!res.ok) {
    return {
      items: [],
      status: res.statusCode === 429 ? "rate_limited" : "unavailable",
      detail: res.reason,
    };
  }
  const items: VisualReferenceImage[] = [];
  for (const row of res.data.results ?? []) {
    const imgCheck = safePublicUrl(row.url);
    if (!imgCheck.ok || typeof row.url !== "string") continue;
    const thumbCheck = safePublicUrl(row.thumbnail);
    const pageCheck = safePublicUrl(row.foreign_landing_url);
    const mime =
      typeof row.filetype === "string" && row.filetype.toLowerCase().includes("svg")
        ? "image/svg+xml"
        : typeof row.filetype === "string"
        ? `image/${row.filetype.toLowerCase()}`
        : null;
    items.push({
      source: "openverse",
      kind: mime === "image/svg+xml" ? "svg_or_symbol" : "photo_moodboard",
      query_used: query,
      title: sanitizeUntrustedText(row.title ?? query),
      image_url: imgCheck.url.toString(),
      thumbnail_url: thumbCheck.ok ? thumbCheck.url.toString() : imgCheck.url.toString(),
      page_url: pageCheck.ok ? pageCheck.url.toString() : imgCheck.url.toString(),
      mime_type: mime,
      creator: typeof row.creator === "string" ? sanitizeUntrustedText(row.creator) : null,
      license: typeof row.license === "string" ? sanitizeUntrustedText(row.license) : null,
      tags: (row.tags ?? [])
        .map((t) => (typeof t.name === "string" ? sanitizeUntrustedText(t.name) : ""))
        .filter(Boolean)
        .slice(0, 6),
    });
  }
  return {
    items,
    status: items.length > 0 ? "ok" : "empty",
    detail: items.length > 0 ? `${items.length}_openverse_images` : "no_openverse_results",
  };
}

interface WikimediaResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        imageinfo?: Array<{
          url?: string;
          thumburl?: string;
          descriptionurl?: string;
          mime?: string;
          extmetadata?: {
            Artist?: { value?: string };
            LicenseShortName?: { value?: string };
          };
        }>;
      }
    >;
  };
}

function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

async function searchWikimediaCommons(
  fetchFn: typeof fetch,
  query: string,
  limit: number
): Promise<{
  items: VisualReferenceImage[];
  status: "ok" | "empty" | "unavailable" | "rate_limited";
  detail: string;
}> {
  const searchQuery = `${query} filetype:bitmap|drawing`;
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(searchQuery)}` +
    `&gsrnamespace=6&gsrlimit=${limit}&prop=imageinfo&iiprop=url|mime|extmetadata&iiurlwidth=480&format=json`;
  const res = await fetchJsonSafe<WikimediaResponse>(fetchFn, url);
  if (!res.ok) {
    return {
      items: [],
      status: res.statusCode === 429 ? "rate_limited" : "unavailable",
      detail: res.reason,
    };
  }

  const items: VisualReferenceImage[] = [];
  for (const page of Object.values(res.data.query?.pages ?? {})) {
    const info = page.imageinfo?.[0];
    const imgCheck = safePublicUrl(info?.url);
    if (!info || !imgCheck.ok) {
      continue;
    }
    const thumbCheck = safePublicUrl(info.thumburl);
    const descCheck = safePublicUrl(info.descriptionurl);
    const mime = typeof info.mime === "string" ? info.mime.toLowerCase() : null;
    if (mime && !mime.startsWith("image/")) continue;

    const kind: VisualReferenceImage["kind"] =
      mime === "image/svg+xml"
        ? "svg_or_symbol"
        : /diagram|emblem|icon|crest|seal/i.test(page.title ?? "")
        ? "illustration"
        : "photo_moodboard";

    items.push({
      source: "wikimedia_commons",
      kind,
      query_used: query,
      title: sanitizeUntrustedText((page.title ?? query).replace(/^File:/i, "")),
      image_url: imgCheck.url.toString(),
      thumbnail_url: thumbCheck.ok ? thumbCheck.url.toString() : imgCheck.url.toString(),
      page_url: descCheck.ok ? descCheck.url.toString() : imgCheck.url.toString(),
      mime_type: mime,
      creator: info.extmetadata?.Artist?.value
        ? sanitizeUntrustedText(stripHtmlTags(info.extmetadata.Artist.value))
        : null,
      license: info.extmetadata?.LicenseShortName?.value
        ? sanitizeUntrustedText(stripHtmlTags(info.extmetadata.LicenseShortName.value))
        : null,
      tags: [],
    });
  }

  return {
    items,
    status: items.length > 0 ? "ok" : "empty",
    detail: items.length > 0 ? `${items.length}_wikimedia_files` : "no_wikimedia_results",
  };
}

async function inspectCompetitorVisual(
  fetchFn: typeof fetch,
  rawUrl: string
): Promise<CompetitorVisualObservation> {
  const checked = safePublicUrl(rawUrl);
  if (!checked.ok) {
    return {
      url: rawUrl,
      access_status: "invalid_url",
      missing_reason: checked.reason,
      theme_color: null,
      detected_css_hexes: [],
      detected_fonts: [],
      inline_svg_count: 0,
    };
  }
  try {
    const res = await safeFetchPublicUrl(
      checked.url.toString(),
      {
        headers: { "User-Agent": RESEARCH_USER_AGENT },
        signal: AbortSignal.timeout(DEFAULT_FETCH_TIMEOUT_MS),
      },
      fetchFn
    );
    if (res.status === 401 || res.status === 403) {
      return {
        url: checked.url.toString(),
        access_status: "blocked",
        missing_reason: `http_${res.status}_blocked`,
        theme_color: null,
        detected_css_hexes: [],
        detected_fonts: [],
        inline_svg_count: 0,
      };
    }
    if (!res.ok) {
      return {
        url: checked.url.toString(),
        access_status: "unavailable",
        missing_reason: `http_${res.status}`,
        theme_color: null,
        detected_css_hexes: [],
        detected_fonts: [],
        inline_svg_count: 0,
      };
    }
    const html = await res.text();
    const signals = extractWebBrandSignals(html, checked.url.toString());
    return {
      url: signals.audited_url,
      access_status: "accessible",
      missing_reason: "",
      theme_color: signals.theme_color,
      detected_css_hexes: signals.detected_css_hexes,
      detected_fonts: signals.detected_fonts.map((f) => sanitizeUntrustedText(f)),
      inline_svg_count: signals.inline_svg_count,
    };
  } catch (err) {
    return {
      url: checked.url.toString(),
      access_status: "unavailable",
      missing_reason: err instanceof Error ? err.message : "network_error",
      theme_color: null,
      detected_css_hexes: [],
      detected_fonts: [],
      inline_svg_count: 0,
    };
  }
}

function dedupeImages(list: VisualReferenceImage[]): VisualReferenceImage[] {
  const seen = new Set<string>();
  const out: VisualReferenceImage[] = [];
  for (const item of list) {
    if (seen.has(item.image_url)) continue;
    seen.add(item.image_url);
    out.push(item);
  }
  return out;
}

/**
 * Researches internet visual references (Openverse CC + Wikimedia Commons photos/SVGs),
 * cognitive everyday word associations (Datamuse), semiotic collective-memory metaphors,
 * WCAG-verified everyday color anchors, and optional competitor visual saturation so
 * brands can innovate instead of copying category clichés (G01, G02, G04, G12, Lote 07/11).
 */
export async function researchBrandVisualAssociations(
  store: MarketingStore,
  input: BrandVisualResearchInput
): Promise<BrandVisualResearchResult> {
  const brandName = input.brandName.trim();
  const rawKeywords = input.conceptKeywords.map((k) => k.trim()).filter(Boolean);
  if (!brandName || rawKeywords.length === 0) {
    return {
      status: "invalid_input",
      missing_reason: "brand_name_and_concept_keywords_required",
      brand_name: brandName,
      resolved_niche: "custom_category",
      niche_benchmark: null,
      collective_memory_map: {
        saturated_cliches_to_avoid: [],
        daily_objects_and_artifacts: [],
        sensory_and_emotional_cues: [],
        color_memory_anchors: [],
        non_generic_logo_directions: [],
      },
      semantic_associations: [],
      visual_references: {
        photographic_moodboard: [],
        vector_and_symbol_references: [],
        source_statuses: [],
      },
      competitor_visual_saturation: {
        inspected: [],
        overused_competitor_hexes: [],
        differentiation_note: "",
      },
      curated_search_portals: [],
      persisted_knowledge: { source_id: null, fragment_id: null },
    };
  }

  const fetchFn = input.fetchImpl ?? fetch;
  const maxImages = Math.max(1, Math.min(12, Math.round(input.maxImagesPerQuery ?? 5)));
  const resolvedNiche = resolveBrandNiche(input.niche);
  const benchmark = resolvedNiche ? NICHE_BRAND_BENCHMARKS[resolvedNiche] : null;
  const atlas = resolvedNiche ? COLLECTIVE_MEMORY_ATLAS[resolvedNiche] : null;

  const primaryKeyword = rawKeywords[0] ?? brandName;
  const secondaryKeywords = rawKeywords.slice(1, 3);
  const semanticTerms = [primaryKeyword, ...secondaryKeywords].slice(0, 3);

  const imageQueries: string[] = [
    rawKeywords.slice(0, 2).join(" "),
    ...(atlas?.visual_metaphor_queries.slice(0, 2) ?? [`${primaryKeyword} minimalist geometric symbol`]),
  ];
  const uniqueImageQueries = [...new Set(imageQueries.map((q) => q.trim()).filter(Boolean))];

  // Run live cognitive association searches + Openverse & Wikimedia image searches in parallel
  const [semanticAssociations, openverseRuns, wikimediaRuns, competitorObservations] =
    await Promise.all([
      Promise.all(semanticTerms.map((term) => fetchDatamuseAssociations(fetchFn, term))),
      Promise.all(uniqueImageQueries.map((q) => searchOpenverseImages(fetchFn, q, maxImages))),
      Promise.all(
        uniqueImageQueries.map((q) => searchWikimediaCommons(fetchFn, q, maxImages))
      ),
      Promise.all(
        (input.competitorUrls ?? [])
          .slice(0, 5)
          .map((u) => inspectCompetitorVisual(fetchFn, u))
      ),
    ]);

  const sourceStatuses: BrandVisualResearchResult["visual_references"]["source_statuses"] = [];
  for (const s of semanticAssociations) {
    sourceStatuses.push({
      provider: "datamuse",
      query: s.seed_term,
      status:
        s.access_status === "accessible"
          ? "ok"
          : s.access_status === "rate_limited"
          ? "rate_limited"
          : s.access_status === "empty"
          ? "empty"
          : "unavailable",
      returned_count: s.triggered_words.length + s.descriptor_adjectives.length,
      detail: s.missing_reason || "datamuse_rel_trg_and_rel_jja",
    });
  }
  uniqueImageQueries.forEach((q, idx) => {
    const ov = openverseRuns[idx];
    if (ov) {
      sourceStatuses.push({
        provider: "openverse",
        query: q,
        status: ov.status,
        returned_count: ov.items.length,
        detail: ov.detail,
      });
    }
    const wm = wikimediaRuns[idx];
    if (wm) {
      sourceStatuses.push({
        provider: "wikimedia_commons",
        query: q,
        status: wm.status,
        returned_count: wm.items.length,
        detail: wm.detail,
      });
    }
  });

  const allImages = dedupeImages([
    ...openverseRuns.flatMap((r) => r.items),
    ...wikimediaRuns.flatMap((r) => r.items),
  ]);
  const photographicMoodboard = allImages.filter((i) => i.kind === "photo_moodboard");
  const vectorAndSymbolRefs = allImages.filter((i) => i.kind !== "photo_moodboard");

  // Detect overused hexes across inspected competitors
  const hexCounts = new Map<string, number>();
  for (const obs of competitorObservations) {
    for (const h of obs.detected_css_hexes) {
      hexCounts.set(h, (hexCounts.get(h) ?? 0) + 1);
    }
  }
  const overusedCompetitorHexes = [...hexCounts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([hex]) => hex);

  const fallbackDailyObjects = [
    `Herramienta u objeto táctil cotidiano ligado a "${primaryKeyword}" (evitar el ícono obvio del sector)`,
    `Rastro o huella del momento de uso exitoso ("antes vs después" en un solo trazo geométrico)`,
    `Material físico reconocible del entorno del cliente (${input.countryOrCulture ?? "mercado objetivo"})`,
  ];

  const fallbackAnchors: ColorMemoryAnchor[] = [
    buildColorAnchor({
      anchor_name: `Ancla neutra editorial + acento propio para ${brandName}`,
      everyday_material_reference: `Superficie natural ligada a "${primaryKeyword}" con tinta oscura legible`,
      foreground_hex: "#0F172A",
      background_hex: "#FAF8F5",
      accent_hex: "#B45309",
      perceptual_rationale:
        "Jerarquía 60-30-10 con contraste tipográfico WCAG 2.1 AA verificado; evita gradientes genéricos AI slop.",
    }),
  ];

  const fallbackLogoDirections: NonGenericLogoDirection[] = [
    buildLogoDirection({
      archetype: "metaphor_blend",
      concept_title: `Metáfora de objeto cotidiano + "${primaryKeyword}"`,
      visual_combination: `Combinar la silueta simplificada de un objeto diario asociado a "${primaryKeyword}" con una geometría de 2 piezas encajando.`,
      why_not_generic: "Traduce el beneficio diario del cliente en una forma recordable en 1 segundo en lugar de ilustrar el nombre literalmente.",
      doodle_and_32px_test_plan: "Dibujable de memoria en 3 trazos; probar en negro sólido a 16px (favicon) y 40px (WhatsApp Business).",
      primary_hex: "#0F172A",
      background_hex: "#FAF8F5",
    }),
  ];

  const metaphorSearchSeed =
    atlas?.visual_metaphor_queries[0] ?? `${rawKeywords.join(" ")} everyday object texture`;
  const symbolSearchSeed = `${primaryKeyword} geometric symbol minimalist mark`;
  const curatedSearchPortals = [
    {
      platform: "Google Images (objetos y texturas cotidianas)",
      purpose: "Explorar materiales reales, luz y objetos del día a día asociados mentalmente al concepto",
      query: metaphorSearchSeed,
      url: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(metaphorSearchSeed)}`,
    },
    {
      platform: "Pinterest (moodboard cromático y sensorial)",
      purpose: "Buscar paletas de color nacidas de objetos reales, cerámica, empaques y arquitectura",
      query: `${rawKeywords.join(" ")} color palette packaging editorial`,
      url: `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(`${rawKeywords.join(" ")} color palette packaging editorial`)}`,
    },
    {
      platform: "Dribbble / Behance (identidad no genérica)",
      purpose: "Contrastar marcas contemporáneas y verificar que tu símbolo no copie clichés del nicho",
      query: `${symbolSearchSeed} brand identity`,
      url: `https://www.behance.net/search/projects?search=${encodeURIComponent(`${symbolSearchSeed} brand identity`)}`,
    },
    {
      platform: "Wikimedia Commons SVG (geometría y emblemas libres)",
      purpose: "Inspeccionar símbolos históricos, botánicos o técnicos libres de derechos en vector limpio",
      query: `${primaryKeyword} emblem icon svg`,
      url: `https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(`${primaryKeyword} filetype:bitmap|drawing`)}`,
    },
    {
      platform: "Openverse CC Images",
      purpose: "Referencia fotográfica Creative Commons para anuncios, moodboards y paletas reales",
      query: metaphorSearchSeed,
      url: `https://openverse.org/search/image?q=${encodeURIComponent(metaphorSearchSeed)}`,
    },
  ];

  const anyLiveSuccess =
    sourceStatuses.some((s) => s.status === "ok");
  const anyLiveFailure = sourceStatuses.some(
    (s) => s.status === "unavailable" || s.status === "rate_limited"
  );
  const overallStatus: BrandVisualResearchResult["status"] =
    anyLiveFailure || !anyLiveSuccess ? "partial" : "ok";
  const missingReason = !anyLiveSuccess
    ? "Todas las fuentes externas de imágenes/asociaciones fallaron o devolvieron vacío; se entrega mapa semiótico curado y URLs de búsqueda."
    : anyLiveFailure
    ? "Algunas consultas externas fallaron o tuvieron límite de tasa; revisa visual_references.source_statuses."
    : "";

  const collectiveMemoryMap = {
    saturated_cliches_to_avoid:
      atlas?.saturated_cliches ?? [
        `Ilustración literal del nombre "${brandName}" o primer ícono genérico de "${primaryKeyword}"`,
        "Degradados morado-neón + destellos (sparkles) o logos 3D complejos ilegibles a 32px",
      ],
    daily_objects_and_artifacts: [
      ...(atlas?.daily_objects_and_artifacts ?? fallbackDailyObjects),
      ...semanticAssociations
        .flatMap((s) => s.triggered_words.slice(0, 4))
        .map((w) => `Asociación cognitiva en vivo ("${w}")`),
    ],
    sensory_and_emotional_cues: [
      ...(atlas?.sensory_and_emotional_cues ?? [
        `Momento cotidiano donde el cliente recuerda o necesita "${primaryKeyword}"`,
      ]),
      ...(input.brandPersonality
        ? [`Personalidad declarada del negocio: ${sanitizeUntrustedText(input.brandPersonality)}`]
        : []),
    ],
    color_memory_anchors: atlas?.color_memory_anchors ?? fallbackAnchors,
    non_generic_logo_directions: atlas?.non_generic_logo_directions ?? fallbackLogoDirections,
  };

  // Persist KnowledgeSource (O07) + SourceFragment (O08) with strict G01 & KT05
  let source: KnowledgeSource | null = null;
  let fragment: SourceFragment | null = null;
  const ts = nowUtc();
  const snapshot = JSON.stringify({
    brand_name: brandName,
    niche: resolvedNiche ?? input.niche,
    keywords: rawKeywords,
    country_or_culture: input.countryOrCulture ?? null,
    semantic_associations: semanticAssociations,
    top_images: allImages.slice(0, 10).map((i) => ({
      source: i.source,
      title: i.title,
      url: i.image_url,
    })),
    overused_competitor_hexes: overusedCompetitorHexes,
  });
  const hash = `sha256:${crypto.createHash("sha256").update(snapshot).digest("hex")}`;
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
        kind: "brand_visual_research",
        title: sanitizeUntrustedText(`Visual & Collective Memory Research: ${brandName}`),
        author: input.actor,
        original_uri: `closeloop://brand-research/${input.businessId ?? "public"}/${encodeURIComponent(brandName)}`,
        received_at: ts,
        published_at: null,
        content_hash: hash,
        language: "und",
        access_status: anyLiveSuccess ? "accessible" : "inaccessible",
        usage_scope:
          scope === "business_private" ? "business_research_only" : "public_reference",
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
        locator: `brand-research:${resolvedNiche ?? input.niche}`,
        original_text_or_asset: sanitizeUntrustedText(snapshot),
        extraction_method: "openverse_wikimedia_datamuse_collective_memory",
        modality: "web_summary",
        coverage: "creative_commons_images_svg_and_semantic_triggers",
        limitations: [
          "external_images_are_reference_moodboard_not_own_trademark_assets",
          "final_logo_requires_trademark_clearance_and_svg_stress_test",
        ],
      }
    );
  }

  return {
    status: overallStatus,
    missing_reason: missingReason,
    brand_name: brandName,
    resolved_niche: resolvedNiche ?? "custom_category",
    niche_benchmark: benchmark,
    collective_memory_map: collectiveMemoryMap,
    semantic_associations: semanticAssociations,
    visual_references: {
      photographic_moodboard: photographicMoodboard,
      vector_and_symbol_references: vectorAndSymbolRefs,
      source_statuses: sourceStatuses,
    },
    competitor_visual_saturation: {
      inspected: competitorObservations,
      overused_competitor_hexes: overusedCompetitorHexes,
      differentiation_note:
        overusedCompetitorHexes.length > 0
          ? `Colores repetidos en múltiples competidores (${overusedCompetitorHexes.join(", ")}): evita basar tu acento principal en ellos para maximizar Uniqueness (MC-88 / CF-29).`
          : "Combina las referencias de objetos cotidianos con 1 solo color de acento propio y contraste WCAG >= 4.5:1.",
    },
    curated_search_portals: curatedSearchPortals,
    persisted_knowledge: {
      source_id: source?.id ?? null,
      fragment_id: fragment?.id ?? null,
    },
  };
}
