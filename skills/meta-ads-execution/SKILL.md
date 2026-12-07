---
name: meta-ads-execution
description: Operación técnica de Meta Ads (P2 lectura y P6 escrituras acotadas) bajo Andromeda/GEM, Advantage+, Conversion Leads y control estricto de políticas (O05, O06, O29).
---

# Operación Técnica de Meta Ads (`P2` / `P6` / `O05` / `O06` / `O22`–`O23`)

## Arquitectura Actual 2025–2026 (`MC-06`–`MC-10`, `KT10`)
- **Andromeda + GEM (`MC-114` / `CF-39`):** el creativo segmenta. Cambios cosméticos (mismo guion variando solo color de fondo o fuente) colapsan bajo el mismo **Entity ID**; diseñar **3–6 conceptos distintos** (Persona × Ángulo/Objeción × Formato UGC/Estático/Historia) usando frases literales de reseñas reales de clientes.
- **Message Match Post-Clic (`MC-114`):** el titular `<h1>` de la landing o mensaje inicial debe responder textualmente al hook del anuncio ganador para alimentar señales limpias de conversión a GEM.
- **Flujo retirado (`KT10`):** no proponer Dynamic Creative (`3:2:2`) clásico a nivel de ad-set ni el botón independiente *Flexible Format*; usar anuncios individuales consolidados o **Advantage+ creative / Flexible media**.
- **Presupuestos PYME (`MC-09`, `CF-01`):** no fragmentar el gasto semanal impidiendo alcanzar señal útil; evaluar por economía real (`CPQL` y contribución), no por el aviso amarillo *Learning Limited* aislado.

## Reglas de Seguridad y Conexión (`G06`–`G09`, `AT02`, `AT05`–`AT07`)
1. **Lectura primero (`P2`):** verificar `O05 CapabilityProof` con scopes solo-lectura (`ads_read`, `read_insights`) o **Ads MCP Server Rules** antes de cualquier análisis.
2. **Nunca escribir sin `O06 AuthorizationPolicy` + `draft_hash` coincidente (`AT05`):** toda creación/cambio de campaña pasa por `authorizeOperation()` (`src/policies/check.ts`).
3. **Por defecto crear en `PAUSED`:** verificar estado remoto posterior (`G07`) y emitir `O29 ActionReceipt`.
4. **Ante error ambiguo (`AT07`):** prohibido reenviar ciegamente; reconciliar por ID y recibo antes de reintentar (`G08`).
5. **No declarar ROI causal sin método (`G15`, `Gordon et al. 2019`):** reportar ROAS atribuido separado de contribución observada e incrementalidad real.
