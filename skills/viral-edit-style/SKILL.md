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
2. **Optimización por Plataforma:**
   - **Instagram Reels (`Sends per Reach`, Adam Mosseri):** incluir un *DM-trigger* explícito o implícito (situación exacta de *"mándaselo a alguien que necesita ver esto / le pasa esto"*).
   - **TikTok (`Completion Rate` ~70%+ / Loop):** ritmo cerrado sin pausas muertas, *open loop* en los primeros 2s que solo se cierra al final, y cierre que conecta con el segundo 0 en piezas <15s.
   - **YouTube Shorts (`Viewed vs Swiped Away` + APV):** interrupción visual/auditiva en el segundo `0.0–1.5` y **prohibido reciclar archivos con marca de agua de TikTok** (`watermarkFreeVerified: true`).

## Qué extraer de videos virales de referencia + Social Search (`MC-76`)
1. **Gancho (0–3s):** interrupción visual, texto de alto contraste (`MC-58`) y encuadre.
2. **Ritmo y montaje:** cortes cada 1.5–3s, zooms suaves, B-roll demostrativo (`MC-32`).
3. **Subtítulos en zona segura `9:16` (`MC-31`):** dentro de `X[60..930]`, `Y[220..1580]` sobre `1080×1920`.
4. **Social Search ("Search Everywhere"):** asegurar que la **keyword principal** esté (a) pronunciada en voz (ASR), (b) escrita en pantalla dentro de la zona segura (OCR) y (c) incluida en título/caption para capturar el tráfico de *Search Later* (`MC-63`).
5. **Mapeo a HyperFrames (`O20`):** parametrizar la estructura en `buildHyperFramesProject()` (`src/media/hyperframes-spec.ts`) con `viralityPlan` y revisar el MP4 exportado antes de aprobar (`G14`).
