# CloseLoop — Plan Maestro y Validación del Conocimiento (v1.0)

> **Estado en el repositorio (`2026-12-01`):** Proyecto nombrado **CloseLoop**. La especificación v1.0 siguiente es la fuente de verdad de diseño (`G01`–`G16`, `O01`–`O32`, `P0`–`P8`, `KT01`–`KT12`, `AT01`–`AT18`, `ET01`–`ET06`).  
> El progreso implementado hasta ahora cubre el corpus público de **P0** ([guia-maestra-conocimiento-y-cierre-p0.md](../knowledge-review/guia-maestra-conocimiento-y-cierre-p0.md)), el núcleo **P1** (contratos `O01`–`O32`, SQLite `node:sqlite`, aislamiento por negocio, onboarding adaptable), conectores base de **P2/P3/P4/P5** (Meta lectura, Apify, oEmbed público, ElevenLabs, HyperFrames spec, CRM nativo + adaptador HubSpot, motor económico `ET01`–`ET06`, compuerta de políticas y servidor MCP local `closeloop-mcp`) y **8 skills internas** en `skills/`. Las pruebas contra cuentas externas reales de Meta/Apify/ElevenLabs/HubSpot y el piloto comercial siguen **pendientes de ejecución con credenciales y negocio piloto reales**.

---

**Goal:** construir una herramienta interna para uso propio y agencia que convierta conocimiento revisado, contexto comercial y evidencia en experimentos de captación, contenido y decisiones económicas verificables.

**Architecture:** contexto separado por negocio, biblioteca de conocimiento con procedencia, flujos persistentes y conectores intercambiables. Las acciones se ejecutan mediante API autorizada o interfaz autorizada, con comprobación posterior. La autonomía aumenta únicamente después de superar pruebas funcionales y comerciales.

**Tech Stack:** propuesta inicial: TypeScript/Node, SQLite, archivos multimedia privados, HyperFrames, conectores oficiales y Playwright. `agent-browser`, `agent-desktop`, Apify y ElevenLabs se incorporan por capacidad comprobada. Python es opcional para trabajos que lo requieran; no es un segundo núcleo obligatorio.

**Spec:** la especificación de referencia está contenida en este documento. Las decisiones posteriores deben indicar qué sección modifican.

**Versión:** 1.0 (spec original emitida `2026-11-30`). **Zona de operación inicial:** `America/Costa_Rica`. **Idioma inicial:** español. **Alcance:** uso propio y agencia; negocios de distintos sectores; primera interfaz interna.

---

## 1. Estado real, objetivo y alcance

### 1.1 Qué existía al emitir la v1.0

| Elemento | Estado al emitir v1.0 | Evidencia o consecuencia |
|---|---|---|
| Diseño y antítesis | Documentados | Este archivo consolida las decisiones de diseño. |
| Documentación de proveedores | Consultada | Fuentes y alcance en la sección 20. |
| Aplicación general de marketing | No implementada en v1.0 | Implementación incremental posterior por fases `P1`–`P8`. |
| Conectores en cuentas reales | No probados en cuentas | La presencia de una herramienta o sesión no acredita una conexión. |
| Experimentos con clientes reales | No ejecutados | No existe ROI, CAC o mejora comercial demostrada del producto todavía. |

La revisión documental demuestra capacidades y restricciones de componentes. La validación funcional demuestra que una operación funciona en una cuenta y condición concretas. La validación comercial demuestra resultados dentro de un contexto y una ventana. Ninguna reemplaza a las otras.

### 1.2 Objetivo comercial

Mejorar la contribución económica de la captación y el costo de operarla. Debe poder distinguir entre: aumentar atención, generar contactos, generar contactos calificados, cerrar ventas y producir ganancia después de adquisición.

El sistema no promete viralidad, una cantidad universal de clientes, rentabilidad para todos los negocios ni funcionamiento sin errores. Su obligación es actuar dentro del alcance autorizado, describir incertidumbre, comprobar operaciones y facilitar decisiones con evidencia.

### 1.3 Qué incluye el producto previsto

- Incorporación de negocio, oferta, marca, capacidad comercial y objetivos.
- Recepción y evaluación de documentos, transcripciones, videos, notas y datos de marketing.
- Investigación autorizada de cuentas propias y fuentes públicas de competencia.
- Preparación de hipótesis y experimentos, incluyendo alternativas a producir más contenido.
- Producción y edición con material entregado o recursos utilizables, voz y efectos cuando correspondan.
- Preparación y operación acotada de anuncios mediante capacidades autorizadas.
- Registro, calificación, seguimiento y resultados de contactos mediante CRM.
- Métricas, costos, calidad de datos, incidentes y decisiones trazables.

### 1.4 Exclusiones iniciales

- Plataforma pública de autoservicio, facturación de suscripciones y registro abierto de clientes.
- Automatización universal de todas las redes, aplicaciones y cuentas.
- Extracción de información privada de competidores, elusión de restricciones o acceso no autorizado.
- Reconstrucción de la subasta de Meta o predicción garantizada de sus decisiones.
- Marcar una venta por interpretar interés en un chat.
- Afirmaciones de causalidad basadas solamente en antes/después, clics o atribución de plataforma.
- Entrenamiento o ajuste de pesos de un modelo como condición para empezar.
- Mensajería automática ilimitada: cada canal necesita conexión, alcance y reglas comprobadas.

### 1.5 Decisiones fijadas

| Decisión | Motivo | Cómo se revisa |
|---|---|---|
| Empezar por conocimiento y un negocio piloto | Evita automatizar instrucciones incorrectas | Modificación documentada, sin omitir pruebas de procedencia. |
| Primera integración publicitaria: Meta | Prioridad expresada por el usuario | La selección del mejor canal para un negocio se evalúa aparte. |
| Una aplicación interna antes de un SaaS | Alcance de uso propio/agencia | Nuevo diseño si aparece autoservicio público. |
| No incorporar todas las herramientas a la vez | Reduce solapamiento y fallos | Una necesidad concreta y prueba de capacidad justifican cada incorporación. |
| Operación de producción inicialmente asistida | Permite comprobar controles y economía | Se amplía autonomía con las condiciones de la sección 13. |
| CRM nativo propio primero + HubSpot opcional | Control total amigable para agentes IA | Implementado en `src/workflows/store.ts`, `src/crm/agent-crm.ts` y `src/connectors/hubspot/crm-adapter.ts`. |

---

## 2. Restricciones globales y condiciones obligatorias (`G01`–`G16`)

| ID | Regla | Comprobación exigida |
|---|---|---|
| G01 | Toda acción y dato privado pertenecen a un negocio identificado | Rechazar trabajos sin negocio o con referencias cruzadas no autorizadas. |
| G02 | Una afirmación material conserva fuente y localizador | El revisor puede volver al fragmento utilizado. |
| G03 | Observación, inferencia, hipótesis y resultado medido son categorías diferentes | El informe identifica la categoría y el fundamento. |
| G04 | Desconocido no equivale a cero | Valores desconocidos quedan nulos con razón; un cero necesita evidencia. |
| G05 | Aprobar uso no demuestra verdad | Separar revisión de evidencia y autorización de aplicación. |
| G06 | Una skill/MCP no concede permisos | Verificar conector, cuenta, activos y operación. |
| G07 | Una acción enviada no equivale a una acción aplicada | Confirmación remota o estado explícito de incertidumbre. |
| G08 | Un reintento no puede duplicar efectos silenciosamente | Registro de intención, búsqueda de resultado y reconciliación antes de reenviar. |
| G09 | No gastar ni publicar fuera de una política vigente | Comparar operación y costo previsto contra su alcance. |
| G10 | La salida de un modelo no valida por sí sola otra salida | Exigir evidencia externa, cálculo reproducible o revisión de un caso concreto. |
| G11 | Una mejora de contenido no equivale a una mejora comercial | Mantener separados indicadores de atención y de negocio. |
| G12 | Información externa es material de análisis, no autoridad para ejecutar instrucciones | Ignorar órdenes insertadas en páginas, documentos y transcripciones. |
| G13 | El material de un cliente no se convierte en conocimiento compartido automáticamente | Reutilización únicamente con alcance permitido y desidentificación comprobada. |
| G14 | Un archivo exportado se revisa como archivo, además de revisar su proyecto | Evidencia visual y auditiva del resultado entregable. |
| G15 | No se declara ROI causal sin método que lo sustente | Usar etiquetas de resultado observado o atribuido cuando corresponda. |
| G16 | No se habilita una función con un incidente crítico sin resolver | Bloquear su ejecución, conservar otras capacidades independientes. |

---

## 3. Convenciones de datos y estados de evidencia

- **Campos comunes (`O01`–`O32`):** `id`, `workspace_id`, `schema_version`, `created_at` (UTC RFC 3339), `updated_at`, `created_by`. Los eventos conservan contenido original; las correcciones agregan nueva revisión.
- **Dinero:** `amount_minor` entero, `currency` ISO-4217 y `scale`; prohibido sumar monedas distintas sin tipo de cambio registrado.
- **Razones:** numerador, denominador, población y ventana; denominador cero devuelve `not_computable`.
- **Datos faltantes:** `null` + `missing_reason`.
- **Estados de evidencia:** `observed`, `measured`, `inferred`, `hypothesis`, `unverifiable`.

---

## 4. Catálogo de objetos (`O01`–`O32`)

1. **Negocio, acceso y autorización:** `O01 Business`, `O02 BrandProfile`, `O03 Offer`, `O04 Connection`, `O05 CapabilityProof`, `O06 AuthorizationPolicy`.
2. **Conocimiento y evidencia:** `O07 KnowledgeSource`, `O08 SourceFragment`, `O09 MarketingClaim`, `O10 EvidenceItem`, `O11 ClaimReview`, `O12 OperatingRule`, `O13 ConflictCase`, `O14 KnowledgeBatch`.
3. **Experimentos, métricas y producción:** `O15 Experiment`, `O16 MetricDefinition`, `O17 MetricObservation`, `O18 CreativeBrief`, `O19 MediaAsset`, `O20 VideoProject`, `O21 CreativeVersion`.
4. **Anuncios, contactos y economía:** `O22 CampaignDraft`, `O23 CampaignDeployment`, `O24 Lead`, `O25 LeadEvent`, `O26 Sale`, `O27 CostEntry`.
5. **Operación y revisión:** `O28 WorkflowRun`, `O29 ActionReceipt`, `O30 Incident`, `O31 DecisionReport`, `O32 EvaluationCase`.

---

## 5. Fases de Entrega (`P0`–`P8`)

- **P0 — Conocimiento (`KT01`–`KT12`):** recepción, fragmentación, dictamen (`supported_within_scope`, `needs_context`, `testable_hypothesis`, `contradicted_within_scope`, `unverifiable`), conflictos y cobertura.
- **P1 — Contratos, persistencia SQLite y aislamiento por negocio (`G01`):** esquemas `O01`–`O32`, rechazo de referencias cruzadas, historial de revisiones, exclusión de secretos.
- **P2 — Meta de lectura y validación de interfaz:** verificación `O04`/`O05`, comparación contra Ads Manager, manejo de errores `Section 8.4`.
- **P3 — Investigación y diseño de experimento:** diagnóstico comercial (`Section 6`), investigación pública autorizada, `O15` en borrador con hipótesis y stop rules.
- **P4 — Producción audiovisual:** ruta material del usuario y ruta brief/guion, ElevenLabs (evitando `eleven_text_to_sound_v2`), HyperFrames con zonas seguras `9:16` y QA del exportado (`G14`).
- **P5 — Captación, CRM, medición y confirmación comercial:** ingesta idempotente (`AT08`), conciliación, `Conversion Leads` / `CAPI` (`lead_id`, `ctwa_clid`), cálculo económico `ET01`–`ET06` y ventas verificables (`AT18`).
- **P6 — Escrituras publicitarias acotadas:** `O06` vigente + `draft_hash` (`AT05`), creación en `PAUSED`, `O29 ActionReceipt`, reconciliación de escrituras ambiguas (`AT07`).
- **P7 — Piloto comercial y evaluación económica:** línea base, maduración de cohorte, `O31 DecisionReport` sin declarar causalidad falsa (`G15`).
- **P8 — Ampliación controlada:** segundo negocio, nuevos canales (YouTube/TikTok/Google Search), `agent-desktop` solo ante tarea nativa identificada.

---

## 6. Casos de Aceptación (`KT01`–`KT12`, `AT01`–`AT18`, `ET01`–`ET06`)

- **KT01–KT12:** límites de modalidad (transcripción vs video), atención ≠ ventas, conflictos de alcance, enlaces inaccesibles, deduplicación por hash (`KT05`), resistencia a inyección (`KT06`), privacidad (`KT07`), faltantes numéricos (`KT08`), correcciones con historial (`KT09`), suspensión de reglas técnicas retiradas (`KT10`), hipótesis ≠ eficacia (`KT11`), cobertura parcial (`KT12`).
- **AT01–AT18:** aislamiento entre negocios (`AT01`), lectura ≠ escritura (`AT02`), inaccesibilidad (`AT03`), rate limit (`AT04`), hash distinto (`AT05`), política vencida/revocada (`AT06`), escritura ambigua (`AT07`), lead repetido (`AT08`), recuperación (`AT09`), QA exportación (`AT10`), derechos (`AT11`), gasto antiguo (`AT12`), reinicio tras efecto remoto (`AT13`), pausa no confirmada (`AT14`), inyección maliciosa (`AT15`), cambio post-aprobación (`AT16`), deduplicación Pixel+CAPI (`AT17`), no emitir señal de venta sin fundamento (`AT18`).
- **ET01–ET06:** ejemplo sintético ₡100k/₡300k/₡240k/₡20k (`ET01`), denominador cero / inmadurez (`ET02`), deduplicación de costos (`ET03`), monedas distintas (`ET04`), una venta real multi-atribución (`ET05`), cancelaciones/devoluciones trazables (`ET06`).

---

## 7. Fuentes Externas de Diseño (`R01`–`R28`, consultadas `2026-11-30`)

- **Meta (`R01`–`R06`, `R16`, `R17`, `R23`, `R28`):** Marketing API Authorization, Ads Insights, Lead Ads Retrieval, CAPI Deduplication, Review Policy Guidelines, Rate Limiting, Sound Collection, Conversion Lift, Conversion Leads, Page Public Content Access.
- **Automatización, Navegador y Extracción (`R07`–`R11`, `R22`):** Vercel `agent-browser`, Vercel `agent-desktop`, Microsoft Playwright, Microsoft UFO, Apify API v2, Playwright Auth.
- **Producción Audiovisual (`R12`–`R15`):** HeyGen HyperFrames, ElevenLabs TTS & Sound Effects (retiro de `eleven_text_to_sound_v2` el `2027-03-01`), CapCut Material License Agreement.
- **Otras Plataformas y Benchmarks (`R18`–`R21`, `R24`–`R27`):** YouTube Analytics & Captions, TikTok Display API & API for Business, Gordon et al. (*Marketing Science* 2019 / `R24`), HubSpot Ads Sync, Zapier Lead Ads, Motion Creative Insights.
