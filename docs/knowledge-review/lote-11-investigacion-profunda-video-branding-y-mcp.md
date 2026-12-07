# Lote P0-11: Investigación Profunda — Video Corto/YouTube Packaging, Meta Andromeda CRO y Estándar MCP

**Fecha de captura:** 2026-12-07
**Alcance:** Síntesis de datos de retención 2025–2026 en video corto (Reels/TikTok/Shorts), ingeniería de empaquetado YouTube (Paddy Galloway / Colin & Samir / MrBeast), diversidad creativa y Message Match en Meta Andromeda, y especificación oficial MCP (`modelcontextprotocol.io`).

---

## 1. Afirmaciones atómicas extraídas (`MC-112` a `MC-115`)

| ID | Afirmación fiel (`MarketingClaim`) | Tipo | Evidencia observada | Dictamen (`ClaimReview.verdict`) | Condiciones y aplicación directa en CloseLoop |
|---|---|---|---|---|---|
| `MC-112` | **Ventanas sub-segundo y algoritmo por plataforma en video corto:** Instagram Reels evalúa parada de scroll en `<= 1.0s` y prioriza **Sends/Shares por DM** (duración óptima 15–30s); TikTok evalúa en `<= 1.5s` y premia **Completion Rate + comentarios** (21–34s+); YouTube Shorts evalúa en `<= 2.0s` con prueba semilla (**hook retention + swipe-through**) y penaliza archivos re-subidos con marca de agua de TikTok. Todas requieren movimiento en el segundo `0` y texto ancla `<= 0.5s`. | Análisis empírico de retención y políticas de plataforma | Patrones públicos 2025–2026 sobre retención temprana y penalización por watermarks. | `supported_within_scope` | **Aplicado en `src/media/hyperframes-spec.ts` y `skills/viral-edit-style/SKILL.md`:** `platform_hook_spec` fija la ventana objetivo exacta por plataforma y exige `watermarkFreeVerified`. |
| `MC-113` | **YouTube Packaging & Hook Engineering (Paddy Galloway / Colin & Samir):** el empaquetado (**Idea + Título + Miniatura**) explica la mayor parte del clic (`CTR`) antes de producir; las miniaturas efectivas usan punto focal único, alto contraste y *Curiosity Gap* sin texto redundante; el video debe cumplir la promesa de la miniatura en segundos, omitir saludos genéricos (*"Hola chicos, bienvenidos"*) y establecer lo que está en juego (*stakes*) antes de `0:45` usando *open loops*. | Caso de estudio y metodología documentada de creadores top | Metodología pública de Paddy Galloway y Colin & Samir. | `supported_within_scope` | **Aplicado en `skills/viral-edit-style/SKILL.md`:** todo guion YouTube debe validar 10 variantes de título + concepto visual de miniatura antes de grabar. |
| `MC-114` | **Meta Andromeda Entity-ID & Landing Message Match:** variaciones cosméticas (cambiar color de fondo o fuente manteniendo el mismo ángulo) colapsan bajo un mismo **Entity ID**; se requiere diversidad conceptual real (**Persona × Ángulo × Formato**) extraída de frases literales de reseñas reales. Además, el `<h1>` de la landing debe coincidir con el hook del anuncio (*Message Match*) para sostener señales limpias de conversión hacia GEM. | Documentación de recuperación publicitaria y CRO | Guías técnicas 2025–2026 de Andromeda y post-click CRO. | `supported_within_scope` | **Aplicado en `skills/meta-ads-execution/SKILL.md` y `skills/cro-and-whatsapp-funnels/SKILL.md`.** |
| `MC-115` | **Especificación oficial MCP — `ToolAnnotations` (`title`, `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`):** sin anotaciones explícitas, los clientes MCP asumen por defecto mutación destructiva no idempotente; las anotaciones mejoran la UX de confirmación pero son únicamente *hints* no confiables por sí mismos y nunca sustituyen aislamiento ni validación en servidor. | Estándar técnico oficial | Especificación Model Context Protocol (`modelcontextprotocol.io`). | `supported_within_scope` | **Aplicado en `src/connectors/mcp/local-server.ts`:** las 21 herramientas declaran `ToolAnnotations` coherentes y probadas automáticamente en `mcp-server.test.ts`. |

---

## 2. Desambiguaciones (`CF-38` a `CF-39`)

| Conflicto | Tensión detectada | Regla operativa en CloseLoop |
|---|---|---|
| `CF-38` | Exportar un solo video "genérico" con marca de agua de TikTok hacia Reels y Shorts vs adaptar ventana de arranque y export limpio. | Prohibido reciclar archivos con watermark (`WatermarkPolicyError` en `hyperframes-spec.ts`); ajustar hook de `0.0–1.0s` para Reels (`DM share trigger`), `0.0–1.5s` para TikTok (`completion + debate`) y `0.0–2.0s` para Shorts. |
| `CF-39` | Crear 10 anuncios cambiando solo fondo azul/rojo creyendo tener "10 tests creativos" vs diversidad real para Andromeda. | Exigir al menos 3 conceptos con distinta persona/dolor/formato; prohibido contar variaciones cosméticas como experimento independiente `O15`. |
