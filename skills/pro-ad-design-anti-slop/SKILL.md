---
name: pro-ad-design-anti-slop
description: Sistema profesional de diseño gráfico y anuncios Anti-AI-Slop con 14 estilos distintos (9 de respuesta directa PYME + 5 Tier-1 de Agencia Global inspirados en campañas Cannes Lions / Coca-Cola / Pepsi: Minimalismo Icónico con Metáfora, Macro Liquid Splash Studio, Split 50/50 Retrato + Bloque de Color, Profundidad 3-Planos con Watermark Desenfocado y Mixed-Media Foto + Tinta 3D). Integra arquitectura multi-capa (CreatiPoster + OpenDesign + Takumi/SVG + PosterLLaVA) y loop visual obligatorio de comparación píxel a píxel.
---

# Professional Ad & Graphic Design — Anti-AI-Slop Studio (Zokral)

Esta skill convierte un brief comercial en **anuncios y piezas gráficas de nivel agencia**, eliminando los 2 pecados capitales del diseño con IA: **(1) texto derretido o inventado** y **(2) estética genérica "AI slop"** (gradientes neón morado-azul, layouts idénticos, tipografías sin personalidad y contraste pobre).

---

## 1. Arquitectura Híbrida de 2 Capas (Lo Mejor de los Repos 2025–2026)

Inspirado en **`CreatiPoster`** (protocolo JSON multi-capa), **`OpenDesign`** (campos variables `{{price}}` y auto-ajuste de texto), **`PosterLLaVA`** (verificación de colisiones espaciales), **`Takumi`/`Satori`** (render vectorial determinista) y **`AI-Visual-Prompt-Cookbook`** (fórmula fotográfica de 7 componentes):

1. **Capa 1 — Fotografía / Arte Limpio (CERO TEXTO):**
   - Si el negocio tiene foto real de su producto, úsala primero.
   - Si se genera fotografía comercial con IA, usa estrictamente la **Fórmula de 7 Componentes** con espacio negativo pre-asignado para la tipografía:
     > `[Formato/Ratio] commercial studio photograph of [Sujeto y textura real]; [Ángulo de cámara: 90° overhead / 45° / eye-level]; [Iluminación y temperatura: directional warm side-light / high-key softbox]; [Fondo sólido o negativo exacto en HEX para fusión sin cortes]; [Zona libre explícita del 40% para tipografía]; [Lente 85mm f/2.8, realismo fotográfico]; STRICT RULE: ZERO text, ZERO logos, ZERO numbers, ZERO watermarks.`
2. **Capa 2 — Composición Tipográfica, Formas Orgánicas y Badges (Vectorial Determinista):**
   - Todo texto (titular, precio, subtítulo, teléfono/WhatsApp, CTA) se renderiza vía **SVG/HTML/CSS → PNG (`rsvg-convert` / `Takumi` / `Playwright`)** con:
     - Auto-escalado de fuente según longitud de texto (`OpenDesign` pattern) para evitar desbordamientos.
     - Comprobación de contraste **WCAG `>= 4.5:1`** (texto normal) y **`>= 3.0:1`** (display gigante).
     - Chequeo de no-colisión entre zonas (`PosterLLaVA` bounding boxes) y zona segura `9:16` cuando sea Reel/Story.
   - Usa la herramienta MCP `ad_design_studio_render` (`src/media/ad-design-studio.ts`) para generar tanto el protocolo JSON multi-capa editable como el SVG/PNG final.

---

## 2. Catálogo de 14 Estilos Profesionales (9 Respuesta Directa PYME + 5 Agencia Global Tier-1)

| Estilo | Cuándo usarlo | Paleta & Contraste | Tipografía & Composición |
|---|---|---|---|
| **1. Dark Gourmet Nocturno** (`dark_gourmet`) | Parrillas, empanadas, burgers nocturnas, delivery cena, licorería artesanal. | `#0E0E0E` fondo + `#F97316` o `#FACC15` acento único + `#FFFFFF`. | Foto en 55% inferior con luz lateral cálida y fusión sin costura; cinta inclinada arriba; titular condensado `leading 0.90`; **estrella dentada de precio** mordiendo el plato. |
| **2. Split Orgánico + Flecha Hand-Drawn** (`organic_split_arrow`) | Platos del día, comida saludable, cocina típica, panadería artesanal, café. | `#7C2D12` terracota / `#1B3B1A` selva + curva `#D97706` mostaza + crema `#FEF3C7`. | Bowl/plato cenital circular al centro + rayos *hand-drawn* + serif itálica + **flecha curva apuntando al círculo de oferta/precio**. |
| **3. Menú Ranking Boutique** (`ranking_best_sellers`) | Postres, pastelería, cafetería, catálogos de 3 productos estrella. | Rayas pastel `#DCE9FA` + papel `#FAF8F2` + tinta `#18181B` + acento `#F4A7B9`. | **Zig-zag `1 → 2 → 3`** con fotos recortadas, píldoras de precio mordiendo cada foto y badge real de prueba social (`Sold X`). |
| **4. Marco Orgánico Alto Contraste** (`organic_promo_frame`) | Promos de fin de semana, combos burger/pollo, fast-casual juvenil. | `#FACC15` marco + masa orgánica `#332117` espresso + `#FFFFFF` + puntos suizos. | Producto hero eye-level sobre masa orgánica oscura, precio en 2 columnas con divisor vertical, arco curvo de invitación y banda inferior WhatsApp. |
| **5. Retail Modular Alto Contraste** (`retail_high_contrast`) | Pollerías, supermercados, ofertas flash por kilo, catálogo semanal. | `#FACC15` o `#FFFFFF` + `#DC2626` rojo oferta + `#111111`. | Titular ultra-bold con sombra dura o `paint-order: stroke fill`, producto recortado gigante, círculo rojo de precio y bloque blanco inferior con número de pedido. |
| **6. Editorial Prestigio & Profundidad** (`editorial_prestige`) | Hoteles, arquitectura, bienes raíces, clínicas premium, moda, turismo. | `#1D1B1A` carbón + `#C9AD82` arena dorada + `#F5F2EB` marfil. | `Cinzel` display gigante con márgenes limpios (`3.3%` izq/der) + **superposición real del sujeto delante de las letras (*depth overlap*)** + micro-copy en 2 columnas con 40% de aire. |
| **7. Cartel Vintage Mid-Century** (`vintage_midcentury`) | Eventos deportivos, cafeterías de especialidad, bares, festivales locales. | Máximo 3 tintas planas (`#323230`, `#CEA21C`, `#EADCB6`). | Ilustración plana estilo *risograph* arriba (`50%`) + bloque tipográfico `Anton` compacto abajo con metadato lateral vertical `90°` de altura exacta. |
| **8. Collage Editorial Kraft / Scrapbook** (`editorial_collage`) | Talleres, educación, marcas creativas, lanzamientos cercanos/comunidad. | Papel kraft `#B89772`, bordes rasgados blancos, acentos vino/salvia. | Capas táctiles con recortes ligeramente rotados (`±3°`) y mezcla controlada de sans condensada + *cutout display*. |
| **9. Miniatura Viral / Urgencia Neo-Bauhaus** (`viral_hook_bold`) | YouTube thumbnails, avisos "Agotado / Últimos cupos", hooks pagados. | Bloques primarios saturados (`#FF4D3D`, `#1D39C4`, `#B7F34D`) o sujeto con **stroke blanco 8px** sobre fondo oscuro. | 1 a 4 palabras gigantes máximo + mirada/expresión humana o forma geométrica masiva. |
| **10. Minimalismo Icónico & Metáfora Visual** (`iconic_minimal_metaphor`) | *Branding* premium, bebidas, lanzamientos de marca, campañas memorables de recordación. | **75–85% campo puro de color de marca** (`#C80815`, `#004B93`, `#ECEEEB`) + tinta de contraste único. | 1 solo producto hero + 1 giro conceptual (sombra proyectada icónica, silueta negativa o ironía challenger) + **2 a 5 palabras máximo**. Cero stickers ni ruido. |
| **11. Macro Liquid Splash & Condensación** (`cgi_splash_hero`) | Bebidas frías, café helado, licores, cosmética líquida, productos de frescura extrema. | Degradado radial monocromático profundo (`#C60C18 → #4B0207` o `#0052B4 → #001133`) con *glow* detrás del envase. | Envase inclinado (`-10°`) con micro-gotas de condensación, *rim light* doble, estallido líquido/hielo y titular compacto al costado o al pie. |
| **12. Split 50/50 Retrato Humano + Bloque de Color** (`split_portrait_brand_block`) | Consumo masivo, moda, gastronomía experiencial, marcas humanas/Gen-Z. | 50% foto editorial cruda full-bleed + 50% bloque plano de color de marca (`#F40009`, `#111111`) con contraste bimodal negro/blanco. | Retrato íntimo disfrutando el producto (cero pose stock) + 3 palabras gigantes apiladas a la izquierda (`leading 0.86`) + micro-CTA en esquina inferior derecha. |
| **13. Profundidad 3-Planos + Watermark Desenfocado** (`depth_watermark_hero`) | Campañas premium de producto en mano, editorial lifestyle, marcas con nombre fuerte. | Fondo saturado de marca + tipografía gigante blanca desenfocada (`blur 14–22px`) + sujeto nítido en primer plano. | 3 planos ópticos reales (watermark gigante detrás → mano/producto nítido con luz dramática → micro-tagline tracked `+0.35em` al pie). |
| **14. Mixed-Media Foto Real + Tinta 3D** (`mixed_media_doodle`) | Campañas veraniegas, cultura joven, cafeterías creativas, retail experiencial. | Fotografía exterior diurna real + tinta negra orgánica (`#111111`) + sello circular de marca. | Trazo *brush* hecho a mano que envuelve físicamente al producto (*detrás y delante* en 3D) conectándolo con un dibujo conceptual minimalista. |

---

## 3. Ban-List Anti-AI-Slop para Diseño Gráfico (Cero Tolerancia)

Rechaza y rehace inmediatamente cualquier pieza que tenga:
- ❌ **Texto renderizado por el modelo de difusión** (letras chuecas, precios con errores, teléfonos ilegibles).
- ❌ **Degradados morado-neón / cian genéricos** o *glassmorphism* borroso en anuncios de comida o negocios locales.
- ❌ **Foto flotando en rectángulo duro sin sombra ni integración** sobre un fondo plano desvinculado.
- ❌ **Badges de precio diminutos o aislados** en un rincón sin jerarquía ni relación visual con el producto.
- ❌ **Márgenes asfixiados (`< 5%`)** o colisión entre texto y el sujeto principal.
- ❌ **Más de 2 familias tipográficas** o interlineado flojo (`> 1.15`) en titulares display.
- ❌ **Estrellas/premios/cifras falsas** inventadas sin respaldo real (`G02`/`G04`).

---

## 4. Loop Obligatorio de Crítica Visual y Mejora Iterativa (Antes de Entregar)

Nunca entregues el primer render sin verlo con tus propios ojos:
1. **Pass 1 (Estructura + Composición):** Genera o busca fotografía real DSLR (Capa 1), renderiza la composición completa (Capa 2) y **abre el PNG resultante con `read_file`**.
2. **Antítesis Visual Forense (Compara lado a lado contra anuncios reales de agencia):**
   - **Realismo físico de sombras:** ¿el objeto recortado tiene *Contact Shadow* oscura y pegada al punto de apoyo + *Ambient Occlusion* difusa amplia (nunca una elipse gris flotando sola)?
   - **¿Debió recortarse o ir full-bleed?** Si la fotografía tiene ambiente humano vivo (barista sirviendo, retrato editorial, burger en mesa oscura, concierto), úsala **full-bleed** con *Split Asimétrico 45/55*, *Borde de Papel Rasgado (`torn paper`)* o *Tarjeta Anclada + Badge Solapado* en lugar de un recorte artificial.
   - **Unificación óptica:** ¿se aplicó grano analógico monocromático (`4.5–6.0σ`) y armonía de temperatura para que tipografía y fotografía pertenezcan a la misma superficie física?
   - **Tipografía y aire:** ¿el *leading* display es apretado (`0.88–0.96`), el *tracking* en etiquetas all-caps está abierto (`+0.12em`), y ningún borde o rostro corta letras importantes?
3. **Pass 2 / Pass 3 (Pulido de Agencia):** Corrige sombras, recortes, bordes rasgados, espaciados y jerarquía; vuelve a inspeccionar el PNG con `read_file` hasta aprobar 100% sin rastro digital ni "AI feel".

---

## 5. Técnicas Avanzadas de Dirección de Arte Real y Reglas Anti-Cortes (Validadas 1:1 en Agencia)

1. **Split Editorial 45/55 o 50/50 Vivo (`Coffee Menu Split` / `Best Coke Ever?`):** 45–50% color sólido de marca o papel limpio con tipografía *left-aligned*, 50–55% fotografía DSLR *full-bleed* con acción humana real (barista sirviendo, persona bebiendo con luz natural). Nunca pongas texto encima de caras.
2. **Editorial Moda/Belleza Full-Bleed + Tarjeta Anclada (`New Shade 30% OFF`):** Fotografía real macro/retrato ocupando 100% del lienzo + tarjeta opaca/translúcida anclada a esquina inferior + círculo de oferta mordiendo el borde de la tarjeta.
3. **Sandwich de Papel Rasgado (`Vení a Probarnos`):** Banda superior e inferior en color vibrante con **silueta real de papel rasgado irregular** (con fibra blanca expuesta en el borde del desgarro) enmarcando fotografía oscura gastronómica real en el centro.
4. **Collage Editorial B&N + Acento Ácido (`Estreno / Cultura Pop`):** Fotografía real en blanco y negro con alto contraste micro-tonal + **1 solo color ácido (`#D4FF00` lima eléctrico)** en anotaciones *hand-drawn* + trozo de papel rasgado blanco sosteniendo el titular display masivo.
5. **Seis Reglas Técnicas Anti-Cortes y Anti-Genérico (Probadas en Loop Visual 1:1):**
   - **Cero costuras horizontales:** Al fundir pared de estudio oscura con fotografía gastronómica, aplica un **degradado alfa cosenoidal (*cosine feather*) de `220–280px`** — nunca pegues una caja de gradiente con borde duro encima de la foto.
   - **Cero recortes laterales por `textLength`:** En `rsvg-convert`, `textLength` no es fiable para titulares gigantes. Controla el ancho óptico real con **`transform="translate(x,y) scale(sx,sy)"`** y garantiza márgenes mínimos (`≥ 3.3%` en `16:9`, `≥ 6%` en vertical).
   - **Tipografía artesanal con cuerpo real:** Usa `paint-order: stroke fill` con `stroke-linejoin="round"` + sombra offset 3D sólida cuando el estilo sea callejero/gastronómico popular, y contraste real de pesos dentro de una misma familia (`Poppins 500` vs `Poppins 900`) cuando sea minimalista.
   - **Depth Overlap arquitectónico/objetual:** Cuando el sujeto tenga silueta icónica (torres, botella, zapatilla), recorta su cielo/fondo en `RGBA` transparente y colócalo **en una capa superior a la tipografía display** para que cruce físicamente por delante de 2–3 letras.
   - **Preservación selectiva en recortes:** Al limpiar fondos blancos/charcos de sombra en recortes de producto, usa *flood-fill* desde bordes y protege regiones interiores cerradas (ej. aros blancos de ruedas, reflejos metálicos) mientras abres huecos reales (ej. interior de asas).
   - **Grano monocromático 35mm (`3.2–5.5σ`) + Bokeh óptico real:** Fotografía de comida con masa horneada mate (sin barniz plástico de IA), profundidad de campo real (`50mm f/1.8`) y grano analógico sutil aplicado al PNG final para soldar texto y foto en una sola película.
