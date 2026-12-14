---
name: pro-ad-design-anti-slop
description: Sistema profesional de diseño gráfico y anuncios Anti-AI-Slop con 9 estilos distintos (Dark Gourmet, Split Orgánico, Menú Ranking Boutique, Marco Orgánico Promo, Retail Alto Contraste, Editorial Prestigio, Cartel Vintage Mid-Century, Collage Kraft/Scrapbook y Miniatura Viral). Integra arquitectura multi-capa (CreatiPoster + OpenDesign + Takumi/SVG + PosterLLaVA) y loop visual obligatorio de comparación y mejora.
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

## 2. Catálogo de 9 Estilos Profesionales (Elige por Nicho, Nunca Repitas Plantilla)

| Estilo | Cuándo usarlo | Paleta & Contraste | Tipografía & Composición |
|---|---|---|---|
| **1. Dark Gourmet Nocturno** (`dark_gourmet`) | Parrillas, empanadas, burgers nocturnas, delivery cena, licorería artesanal. | `#0E0E0E` fondo + `#F97316` o `#FACC15` acento único + `#FFFFFF`. | Foto en 55% inferior con luz lateral cálida; cinta inclinada arriba; titular condensado `leading 0.90`; **estrella dentada de precio** mordiendo el plato. |
| **2. Split Orgánico + Flecha Hand-Drawn** (`organic_split_arrow`) | Platos del día, comida saludable, cocina típica, panadería artesanal, café. | `#7C2D12` terracota / `#1B3B1A` selva + curva `#D97706` mostaza + crema `#FEF3C7`. | Bowl/plato cenital circular al centro + rayos *hand-drawn* + serif itálica + **flecha curva apuntando al círculo de oferta/precio**. |
| **3. Menú Ranking Boutique** (`ranking_best_sellers`) | Postres, pastelería, cafetería, catálogos de 3 productos estrella. | Rayas pastel `#DCE9FA` + papel `#FAF8F2` + tinta `#18181B` + acento `#F4A7B9`. | **Zig-zag `1 → 2 → 3`** con fotos recortadas, píldoras de precio mordiendo cada foto y badge real de prueba social (`Sold X`). |
| **4. Marco Orgánico Alto Contraste** (`organic_promo_frame`) | Promos de fin de semana, combos burger/pollo, fast-casual juvenil. | `#FACC15` marco + masa orgánica `#332117` espresso + `#FFFFFF` + puntos suizos. | Producto hero eye-level sobre masa orgánica oscura, precio en 2 columnas con divisor vertical, arco curvo de invitación y banda inferior WhatsApp. |
| **5. Retail Modular Alto Contraste** (`retail_high_contrast`) | Pollerías, supermercados, ofertas flash por kilo, catálogo semanal. | `#FACC15` o `#FFFFFF` + `#DC2626` rojo oferta + `#111111`. | Titular ultra-bold con sombra dura, producto recortado gigante, círculo rojo de precio y bloque blanco inferior con número de pedido. |
| **6. Editorial Prestigio & Profundidad** (`editorial_prestige`) | Hoteles, arquitectura, bienes raíces, clínicas premium, moda, turismo. | `#181816` carbón + `#C7B189` arena dorada + `#F5F2EB` marfil. | Serif display gigante margen a margen con **superposición del sujeto delante de las letras** + micro-copy en 2 columnas con 40% de aire. |
| **7. Cartel Vintage Mid-Century** (`vintage_midcentury`) | Eventos deportivos, cafeterías de especialidad, bares, festivales locales. | Máximo 3 tintas planas (`#2C2C29`, `#EAB308`, `#F3EED9` o `#FAF6EE` + `#9E1B24`). | Ilustración plana o marco ornamental arriba + bloque tipográfico condensado con metadato lateral vertical `90°`. |
| **8. Collage Editorial Kraft / Scrapbook** (`editorial_collage`) | Talleres, educación, marcas creativas, lanzamientos cercanos/comunidad. | Papel kraft `#B89772`, bordes rasgados blancos, acentos vino/salvia. | Capas táctiles con recortes ligeramente rotados (`±3°`) y mezcla controlada de sans condensada + *cutout display*. |
| **9. Miniatura Viral / Urgencia Neo-Bauhaus** (`viral_hook_bold`) | YouTube thumbnails, avisos "Agotado / Últimos cupos", hooks pagados. | Bloques primarios saturados (`#FF4D3D`, `#1D39C4`, `#B7F34D`) o sujeto con **stroke blanco 8px** sobre fondo oscuro. | 1 a 4 palabras gigantes máximo + mirada/expresión humana o forma geométrica masiva. |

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

## 5. Cuatro Técnicas Avanzadas de Dirección de Arte Real (Nivel Agencia 2026)

1. **Split Editorial 45/55 Vivo (`Coffee Menu Split`):** 45% papel limpio con tipografía *left-aligned* + lista de 3 ítems reales, 55% fotografía DSLR *full-bleed* con acción humana real (ej. barista vertiendo café).
2. **Editorial Moda/Belleza Full-Bleed + Tarjeta Anclada (`New Shade 30% OFF`):** Fotografía real macro/retrato ocupando 100% del lienzo + tarjeta opaca/translúcida anclada a esquina inferior + círculo de oferta mordiendo el borde de la tarjeta (cero recortes falsos).
3. **Sandwich de Papel Rasgado (`Vení a Probarnos`):** Banda superior e inferior en color vibrante con **silueta real de papel rasgado irregular** (con fibra blanca expuesta en el borde del desgarro) enmarcando fotografía oscura gastronómica real en el centro.
4. **Collage Editorial B&N + Acento Ácido (`Estreno / Cultura Pop`):** Fotografía real en blanco y negro con alto contraste micro-tonal + **1 solo color ácido (`#D4FF00` lima eléctrico)** en anotaciones *hand-drawn* (círculo resaltador + flecha) + trozo de papel rasgado blanco sosteniendo el titular display masivo.
