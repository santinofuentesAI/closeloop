---
name: viral-edit-style
description: Extrae gramática estructural de edición y diseña piezas virales con base científica (Berger High-Arousal STEPPS, Sends per Reach en IG, Completion/Loops en TikTok, anti-Swipe-Away y zero-watermark en Shorts, ElevenLabs + HyperFrames + Social Search) sin confundir viralidad con rentabilidad comercial.
---

# Producción Viral y Extracción de Estilo para HyperFrames + ElevenLabs

## Reglas Inquebrantables (`G03`, `G11`, `G14`, `Lote 06`)
1. **Modalidad real obligatoria (`KT01`):** solo describe cortes, planos, tipografía, música o efectos de sonido si inspeccionaste el archivo de video/audio o sus fotogramas/pistas extraídas. Con solo texto, declara el límite.
2. **Separar viralidad de negocio (`G11`, `MC-87`):** un video viral es una **hipótesis de distribución (`O15`)**, no éxito comercial hasta medirse en **CPQL**, **tasa de cierre** y **contribución (`ET01`–`ET06`)**.
3. **Prohibido *clickbait* y testimonios IA falsos (`MC-24`, `MC-54`):** el gancho debe filtrar honestamente al comprador ideal (*Callout honesto*); nunca fabricar clientes ficticios con voz/avatares IA.
4. **Cero música con copyright o assets de CapCut en pauta (`R13`–`R15`):** usar SFX/voz de **ElevenLabs** (plan comercial verificado, prohibido `eleven_text_to_sound_v2`) o bibliotecas con licencia comercial válida.

## Ciencia de la Viralidad Aplicada al Guion (`MC-84`–`MC-86`)
1. **Disparador emocional *High-Arousal* (Berger & Milkman 2012 + STEPPS):**
   - Evitar tono plano, corporativo o tristeza pasiva (suprimen el compartir).
   - Elegir explícitamente 1 motor principal: **Asombro/Revelación (*Awe*)**, **Humor/Ironía autoconsciente**, **Valor Práctico accionable** (*"guárdalo/compártelo"*), **Moneda Social** (hace quedar inteligente al que lo manda) o **Indignación constructiva** ante un mito/abuso real del sector.
2. **Optimización por Plataforma (`MC-112` / `CF-38`):**
   - **Instagram Reels (`<= 1.0s`, `Sends per Reach`, Adam Mosseri):** parada de scroll en `1.0s`, texto ancla `<= 0.5s`, duración óptima `15–30s` e incluir un *DM-trigger* explícito o implícito (situación exacta de *"mándaselo a alguien que necesita ver esto / le pasa esto"*).
   - **TikTok (`<= 1.5s`, `Completion Rate` + comentarios):** ritmo cerrado sin pausas muertas (`21–34s+`), *open loop* temprano que solo se cierra al final, y cierre en loop en piezas cortas.
   - **YouTube Shorts (`<= 2.0s`, `Viewed vs Swiped Away` + prueba semilla):** movimiento desde el fotograma `0` e **estrictamente prohibido reciclar archivos con marca de agua de TikTok** (`watermarkFreeVerified: true` en Reels y Shorts).

## YouTube Largo: Packaging + Retención (`MC-113`, Paddy Galloway / Colin & Samir)
1. **Empaquetado antes de grabar:** redactar 10 títulos + definir concepto visual de miniatura con **punto focal único, alto contraste y Curiosity Gap** sin repetir exactamente el texto del título.
2. **Primeros 45 segundos:** ir directo a la promesa de la miniatura sin saludos tipo *"Hola chicos bienvenidos"* y dejar claro **qué está en juego (*stakes*)** desde el inicio.
3. **Resets de ritmo:** abrir un nuevo *open loop* antes de cerrar el anterior para evitar caídas en el medio del video.

## Qué extraer de videos virales de referencia + Social Search (`MC-76`)
1. **Regla de Movimiento en Segundo `0–1` (`MC-112`, enforzado por `WeakHookError`):** nunca arrancar con plano estático, pausa ni saludo lento (*"Hola chicos / bienvenidos"*). Desde el fotograma `0` debe ocurrir una acción visible (`zeroSecondVisualAction` + `zeroSecondMotionVerified: true`): corte en medio de una acción (*mid-action*), mano entrando a cuadro, cámara caminando/push-in rápido, transición o texto ancla antes de `0.5s`, seguido de *pattern interrupts* cada `1.5–2.5s` (`patternInterruptSeconds`).
2. **Gancho (0–3s):** interrupción visual, texto de alto contraste (`MC-58`) y encuadre.
3. **Ritmo y montaje:** cortes cada 1.5–3s, zooms suaves, B-roll demostrativo (`MC-32`).
4. **Subtítulos en zona segura `9:16` (`MC-31`):** dentro de `X[60..930]`, `Y[220..1580]` sobre `1080×1920`.
5. **Social Search ("Search Everywhere"):** asegurar que la **keyword principal** esté (a) pronunciada en voz (ASR), (b) escrita en pantalla dentro de la zona segura (OCR) y (c) incluida en título/caption para capturar el tráfico de *Search Later* (`MC-63`).
6. **Mapeo a HyperFrames (`O20`):** parametrizar la estructura en `buildHyperFramesProject()` (`src/media/hyperframes-spec.ts`) con `viralityPlan` y revisar el MP4 exportado antes de aprobar (`G14`).
