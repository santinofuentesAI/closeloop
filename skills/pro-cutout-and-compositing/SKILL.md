---
name: pro-cutout-and-compositing
description: Pipeline profesional de recorte (Trimap + Vector Alpha Matting), Color Decontamination (defringing anti-halo), Light Wrap, Ambient Occlusion, Cast Shadows sobre tipografía y fusión física sujeto-fondo para evitar el efecto "pegatina". Obligatoria cada vez que se extraiga una persona, animal o producto para integrarlo en un fondo distinto o en motion graphics.
---

# Pro Cutout & Photorealistic Compositing (`NOBLE` Standard — Zokral)

Un buen diseño falla de inmediato si el sujeto recortado parece una **pegatina con halo brillante, dientes duros o flotando sin sombra**. Esta skill define la física exacta de extracción e integración fotográfica validada en producción.

---

## 1. Regla Previa: ¿Recortar o No Recortar?
- **Usa recorte (`RGBA` transparente)** cuando el diseño exija *Depth Overlap* (el sujeto cruza por delante de `NOBLE` o `BARCELONA`), *Collage Editorial / Smooth Motion*, o fondo sólido de marca (`Super Grill`, `San Bosco`).
- **NO recortes** si la foto tiene escena humana o ambiental viva que aporta emoción (`Pura Pata` Split 50/50, `Paw Lab` con *cosine feather* de `220–280px`).

---

## 2. Pipeline de Extracción Limpia (Cero Agujeros y Cero Halo)

### A. Modelo de Recorte Neuronal (`BiRefNet` / `rembg` cuando haya GPU/modelo)
- Para cabello suelto, pelaje y manos humanas en producción pesada, `BiRefNet` entrega la mejor máscara continua inicial.
- **Advertencia crítica:** ni siquiera `BiRefNet` evita bordes brillantes o agujeros si se pega directo; siempre aplica **Color Decontamination + Light Wrap + Relighting** abajo descritos.

### B. Alpha Matting Determinista con Trimap (Sin depender de GPU externa)
Cuando el sujeto esté sobre pared de estudio o fondo limpio:
1. **Modelo de fondo continuo (`B(y,x)`):** ajusta una superficie cuadrática 2D a los píxeles de las franjas del perímetro (`x < 14%`, `x > 86%`, esquinas superiores) en lugar de usar un color plano único; así absorbes viñetas y degradados reales de estudio.
2. **Construcción del Trimap (3 zonas):**
   - `fg_sure`: silueta principal erosionada `5–7px` hacia adentro (sujeto 100% puro).
   - `bg_sure`: exterior más allá de `9–12px` de dilatación (pared 100% pura).
   - `unknown`: banda de incertidumbre de `16–20px` sobre el borde de pelo/orejas/producto.
   - *Regla anti-huecos:* protege la corona/bordes claros con `binary_fill_holes` y `distance_transform` antes de dilatar; jamás apliques `closing` sin `np.pad(..., constant_values=False)` o se pegará al borde del lienzo.
3. **Alpha Matting Vectorial Continuo:**
   Para cada píxel `I` en `unknown`, obtén el píxel más cercano de `fg_sure` (`F_est`) mediante transformada de distancia (`ndimage.distance_transform_edt(..., return_indices=True)`) y proyecta en RGB:
   $$\alpha = \text{clip}\left(\frac{(I - B_{\text{est}}) \cdot (F_{\text{est}} - B_{\text{est}})}{\|F_{\text{est}} - B_{\text{est}}\|^2 + \epsilon},\ 0,\ 1\right)$$
   Suaviza suavemente (`sigma = 1.0–1.2px`) manteniendo `fg_sure == 1.0`.
4. **Preservación Selectiva en Productos (Regla `Super Grill`):**
   Al limpiar fondos blancos entre patas o estructuras, usa *flood-fill* conectado a los bordes y protege islas interiores legítimas por área/coordenada (ej. aros blancos de ruedas, brillos cromados), abriendo solo huecos vacíos reales (ej. interior de manijas).

---

## 3. Color Decontamination & Relighting (Que Pertenezca al Fondo)

1. **Color Decontamination (*Defringing* Obligatorio):**
   En píxeles semitransparentes del borde (`0.02 < α < 0.96`), la cámara mezcló pared clara con pelo (`I = αF + (1-α)B`). Reemplaza el RGB de esa banda por `F_est` puro (y nunca dejes residuos de `#D8CFC4` ni blanco sobre un fondo `#181614`).
2. **Edge Rim Shadow / Ambient Tint:**
   Atenúa suavemente el borde exterior (`exp(-dist_inside / 18px)`) mezclando `22–30%` con el tono ambiental de la nueva escena (ej. `#1A1715` en estudios oscuros) para eliminar el contorno recortado artificial.
3. **Light Wrap (Luz de Fondo Envolvente):**
   Cuando el sujeto está frente a un fondo claro, brillante o de color saturado (`#C8F53B`, papel crema), envuelve `2–4px` del color del fondo hacia adentro del borde del sujeto al `15–22%` (`screen` / mezcla suave).
4. **Cast Shadow detrás del Sujeto (Profundidad Física Real):**
   Cuando el sujeto cruza por delante de tipografía gigante (`NOBLE`, `BARCELONA`, `DOOM`), **genera una sombra proyectada suave** (`RGBA` negro `#0A0807` al `55–65%` con `GaussianBlur 24–28px`, desplazada `dx +18..24px, dy +18..24px`) en una capa **detrás del sujeto pero delante de la tipografía**. Sin esa sombra proyectada sobre las letras, el Depth Overlap se ve plano.
5. **Base Anclada — Cero Cortes en el Aire:**
   - En retratos y objetos verticales de pie (estilo *Collage Editorial* y *NOBLE*), el sujeto **debe nacer desde abajo fuera del lienzo (`-100px` por debajo del borde)** o fundirse con **disolución cosenoidal vertical (`16–22%` inferior)** hacia el fondo oscuro.
   - Si una foto tiene corte duro de brazos/cuerpo arriba de la cintura sin mesa que lo soporte, deséchala y elige otro encuadre.
6. **Grano Analógico Unificador (`3.2–4.5σ`):**
   Aplica ruido monocromático sutil al render final completo para soldar grano fotográfico del sujeto y vectores tipográficos sobre la misma película.

---

## 4. Checklist de Control Visual (`read_file` Obligatorio)
Antes de aprobar cualquier recorte o anuncio compuesto, haz zoom mental al contorno del PNG:
- [ ] ¿Cero bocados o agujeros en pelo, orejas, dedos o manijas?
- [ ] ¿Cero halo claro/blanco alrededor del sujeto sobre fondos oscuros?
- [ ] ¿El sujeto proyecta sombra real sobre las letras/pared que tiene detrás?
- [ ] ¿Desaparece limpiamente en la base (sangrado `-100px` o disolución suave) sin "flotar en el aire"?
