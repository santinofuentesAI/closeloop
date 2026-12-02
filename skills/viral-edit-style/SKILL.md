---
name: viral-edit-style
description: Extrae gramática estructural de edición de videos virales entregados por el usuario (ritmo, ganchos, subtítulos, audio/SFX para ElevenLabs y HyperFrames) sin confundir viralidad con rentabilidad comercial.
---

# Extracción de Estilo de Edición Viral para HyperFrames + ElevenLabs

## Reglas de Análisis (`G03`, `G11`, `G14`, `Sección 9`)
1. **Modalidad real obligatoria (`KT01`):** solo describe cortes, planos, tipografía, música o efectos de sonido si inspeccionaste el archivo de video/audio o sus fotogramas/pistas extraídas. Con solo transcripción de texto, declara el límite y extrae únicamente estructura de guion.
2. **Separar estilo de resultado comercial (`G11`):** copiar un estilo de edición viral es una **hipótesis de atención/retención (`O15`)**, no garantía de ventas ni ROAS.

## Qué extraer de cada video de referencia
1. **Gancho (0–3s):** tipo de interrupción visual, texto en pantalla (contraste/fluidez `MC-58`), encuadre y filtro de avatar (*Callout* honesto vs clickbait `MC-54`).
2. **Ritmo y montaje:** duración promedio de toma, frecuencia de cambios visuales/B-roll/zooms (`MC-32`), transiciones.
3. **Subtítulos y zonas seguras (`MC-31`):** tamaño, posición dentro de la caja central `870×1360 px` (sobre `1080×1920`), contraste y ritmo palabra-por-palabra.
4. **Diseño sonoro (`Sección 9.2`, `R13`, `R14`):** pausas, voz, niveles de música vs voz, SFX puntuales (para producir con **ElevenLabs** verificando licencia y sin usar `eleven_text_to_sound_v2`).
5. **Mapeo a plantilla HyperFrames (`O20`):** traducir la estructura a HTML/CSS/GSAP parametrizable (`data-start`, `data-duration`) para generar variantes limpias con oferta verificada (`O03`) y revisar el MP4 exportado como archivo (`G14`).
