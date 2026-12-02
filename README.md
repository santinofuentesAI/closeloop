# CloseLoop

**CloseLoop** es una herramienta interna (uso propio y agencia) construida en **TypeScript / Node.js + SQLite** que une **conocimiento revisado con procedencia**, **psicología conductual verificada**, **investigación pública en redes**, **producción audiovisual determinista**, **CRM propio amigable para agentes de IA** y **contabilidad económica estricta**, cerrando el ciclo real entre anuncio → lead → venta verificada → señal de calidad → contribución neta.

> **Filosofía central (`G01`–`G16`):** ningún agente inventa cifras, vistas ni ventas. Si falta un dato o un acceso externo falla, el sistema devuelve `null` + `missing_reason` (`"no sé / no verificable"`). Las métricas de atención (*Hook Rate*, *Hold Rate*, likes) son solo diagnóstico; las decisiones económicas se toman por **CPQL**, **tasa de cierre en cohorte madura** y **Contribución después de adquisición**.

---

## Estado Actual del Proyecto (Verificado al `2026-12-01`)

| Fase | Alcance | Estado real hoy | Evidencia en el repo |
|---|---|---|---|
| **P0 — Conocimiento** | Corpus público inicial (Hormozi, Meta 2026, YouTube/TikTok/CRO, 18+ papers de psicología, noticias CR/MX/AR/PA, Reddit, SEO/AEO/GEO/GBP, Viralidad & KDD 2024, Branding & Logos, Closing/Retención, Innovación/ODI/ERRC) | **Completado en corpus público** (105 afirmaciones `MC-01`–`MC-105`, 35 conflictos `CF-01`–`CF-35`) | `docs/knowledge-review/` + `tests/knowledge/kt-baseline.test.ts` |
| **P1 — Contratos y SQLite** | 32 esquemas `O01`–`O32`, almacenamiento `node:sqlite`, aislamiento por negocio, historial inmutable, onboarding adaptable | **Implementado y verificado** | `src/contracts/`, `src/workflows/store.ts`, `src/business/onboarding.ts` |
| **P2 — Meta Lectura y Políticas** | Compuerta de políticas (`O05`/`O06`), Meta Graph `v26.0` solo-lectura (`/insights`, `/me/adaccounts`) + guía MCP oficial | **Código base + pruebas mockeadas listos** *(pendiente prueba con token real en cuenta)* | `src/policies/check.ts`, `src/connectors/meta/read.ts`, `docs/connections/` |
| **P3 — Investigación Social** | Conectores reales Apify (`IG`, `TT`, `FB`, `Meta Ad Library`) + oEmbed público (`YT`/`TT`) con sanitización `G12` | **Código base + pruebas mockeadas listos** *(pendiente `APIFY_TOKEN` para live)* | `src/connectors/apify/research.ts`, `src/connectors/social/public-oembed.ts` |
| **P4 — Producción Audio/Video** | Conector ElevenLabs TTS/SFX (bloqueando modelo retirado) + constructor HyperFrames con zonas seguras `9:16` | **Base implementada y probada** *(pendiente analizar tus videos virales y `ELEVENLABS_API_KEY`)* | `src/connectors/elevenlabs/audio.ts`, `src/media/hyperframes-spec.ts` |
| **P5 — CRM Nativo + Economía** | CRM propio SQLite para agentes, adaptador HubSpot v3, motor económico `ET01`–`ET06`, auditores SEO/GEO y Branding/Logos, embudos de clientes + Closing/Estrategia + Innovación ODI/ERRC, servidor MCP `closeloop-mcp` | **Implementado y verificado** *(50/50 tests en 15 suites)* | `src/crm/agent-crm.ts`, `src/metrics/economics.ts`, `src/seo/audit.ts`, `src/branding/audit.ts`, `src/sales/`, `src/strategy/`, `src/connectors/mcp/` |
| **P6–P8 — Escritura Meta y Piloto** | Escrituras acotadas en `PAUSED`, CAPI live con `ctwa_clid`/`lead_id`, piloto comercial real y segundo negocio | **Planificado en Plan Maestro** *(pendiente P2/P4/negocio piloto real)* | [plan-maestro-v1.md](./docs/plans/plan-maestro-v1.md) |

---

## Qué Herramientas, Módulos y Capacidades Incluye CloseLoop

### 1. Núcleo de Datos, Contratos y Aislamiento (`src/contracts/` + `src/workflows/`)
- **Los 32 objetos de dominio (`O01`–`O32`):** validados en tiempo de ejecución con `zod` en `src/contracts/` (`business.ts`, `knowledge.ts`, `experiments.ts`, `media.ts`, `ads.ts`, `crm.ts`, `operations.ts`, `common.ts`).
- **Aislamiento estricto por negocio (`src/workflows/store.ts`):**
  - SQLite nativo (`node:sqlite`, cero compilación C++ externa).
  - Bloquea con `BusinessIsolationError` cualquier lectura o referencia cruzada entre `business_id` distintos (`G01`, `AT01`).
  - Registros de eventos (`O25 LeadEvent`, `O29 ActionReceipt`) son inmutables (`ImmutableRecordError`).
  - Revisiones de conocimiento/reglas conservan historial completo (`revision_history`, `KT09`) y detectan fuentes duplicadas por `content_hash` (`KT05`).
- **Dinero y cálculos seguros (`src/contracts/common.ts`):** enteros en unidades menores (`amount_minor`), prohíbe sumar monedas distintas (`CurrencyMismatchError`), fechas UTC RFC 3339 y `computeRatio()` devolviendo `not_computable` cuando el denominador es `0` (`ET02`).

### 2. Onboarding Adaptable por Negocio (`src/business/onboarding.ts`)
Pensado para que cualquier negocio adapte CloseLoop apenas se instala:
- Crea `O01 Business`, `O02 BrandProfile` y `O03 Offer` con país, moneda (`CRC`, `USD`, `MXN`, `ARS`), medios de pago locales (`SINPE_MOVIL`, `TASA_CERO`, `Yappy`, `MSI`), capacidad semanal y SLA.
- Registra automáticamente en `missing_fields` todo dato económico que el dueño aún no entregó (precio, costo variable, capacidad) y genera preguntas concretas sin inventar números (`G04`).

### 3. CRM Propio Amigable para Agentes + HubSpot Opcional (`src/crm/` + `src/connectors/hubspot/`)
- **Fuente de verdad propia (`AgentCrm`):**
  - Ingesta idempotente por `provider_lead_id` (`ctwa_clid`, `lead_id`) o `contact_reference` (`AT08`).
  - Captura `consent_basis` y `self_reported_attribution` (*"¿Cómo nos conociste?"* para detectar *Search Later* y *Dark Social*).
  - Flujo de estados: `received` → `validated` → `contact_attempted` → `contacted` → `qualified` → `quoted` → `won` / `lost` (más `invalid`, `duplicate`, `unreachable`, `pending_customer`, `disqualified`).
  - **Candado anti-alucinación (`AT18`):** prohíbe registrar `O26 Sale` por interpretar interés en un chat; exige `confirmation_basis` verificable (`crm_human_confirmed_invoice`, `payment_gateway_receipt`, `pos_or_erp_sync`, `signed_contract_verified`, o `synthetic_test_sale` aislado de métricas reales).
  - `getAgentSummary()` entrega a los agentes un resumen JSON seguro sin exponer PII cruda y señalando explícitamente `missing_business_fields`.
- **Conector opcional HubSpot (`HubSpotOptionalAdapter`):** sincroniza contactos y deals vía CRM v3 API solo si el negocio activa el conector y tiene token válido, respetando aislamiento por `business_id`.

### 4. Servidor MCP Local (`closeloop-mcp` — `src/connectors/mcp/local-server.ts`)
Arranca con `npm run mcp:start` (protocolo `JSON-RPC 2.0` por `stdio`) para que cualquier cliente compatible (Antigravity, Claude Desktop, Cursor, Codex) opere CloseLoop de forma segura con **15 herramientas**:

| Herramienta MCP | Función |
|---|---|
| `business_onboard` | Da de alta un negocio, marca y oferta preservando faltantes (`G04`). |
| `crm_get_summary` | Devuelve resumen seguro del CRM aislado por `business_id`. |
| `crm_intake_lead` | Registra leads de forma idempotente (`ctwa_clid`/`lead_id`, `AT08`). |
| `crm_transition_lead` | Cambia estado comercial con `evidence_reference` e idempotencia. |
| `crm_record_sale` | Registra venta verificada (`O26`); rechaza inferencias verbales (`AT18`). |
| `social_research_public` | Consulta perfiles/posts/anuncios en IG, TT, FB, Meta Ad Library (Apify) o metadatos públicos YouTube/TikTok (oEmbed). |
| `meta_read_insights` | Consulta insights de Meta Ads en modo **solo lectura** (`P2`). |
| `metrics_evaluate_economics` | Evalúa CPQL, CAC, ROAS atribuido, contribución y retorno observado (`ET01`–`ET06`). |
| `seo_geo_audit` | Audita SEO técnico, AEO, GEO (`OAI-SearchBot`/Bing, `PerplexityBot`, Google AI Overviews) y checklist de Google Business Profile (`Lote 05`). |
| `brand_identity_audit` | Audita identidad visual profesional: contraste WCAG 2.1, SVG/monocromo/micro-escala, Distinctive Brand Assets y benchmarks en 8 nichos (`Lote 07`). |
| `sales_diagnose_closing` | Audita Speed-to-Lead real (`p50`/`p90`), conversión por etapa y cotizaciones estancadas en el CRM (`Lote 08`). |
| `growth_build_strategy` | Calcula CAC máximo permisible y genera blueprint de canales, Good-Better-Best, closing SPIN, retención y entregabilidad email (`Lote 08`). |
| `funnel_design_client` | Diseña el embudo de 5 etapas adaptado al arquetipo del cliente (`whatsapp_direct_ctwa`, `landing_vsl_call`, `lead_form_to_appointment`, `ecommerce_self_serve`). |
| `funnel_audit_and_board` | Audita fugas paso a paso del embudo del cliente, tablero Kanban sin PII y rendimiento por fuente de adquisición. |
| `niche_value_innovation` | Detecta oportunidades ODI (*Underserved Outcomes*), aplica Matriz ERRC (*Blue Ocean*) y genera borrador `O15` de riesgo acotado (`Lote 09`). |

### 5. Conectores Externos y Arquitectura MCP Recomendada (`src/connectors/` + `docs/connections/`)
- **Meta Ads (`src/connectors/meta/read.ts` + MCP oficial `https://mcp.facebook.com/ads`):** lectura de cuentas e insights (`v26.0`), mapeo de errores (`190`, `10/200`, `4/17/613`), emisión de `O05 CapabilityProof`, y separación estricta entre **Solo Lectura (`P2`)** y **Escritura en `PAUSED` (`P6`)** bajo [check.ts](./src/policies/check.ts).
- **WhatsApp Business (MCP oficial `https://mcp.facebook.com/whatsapp_business_tools`):** documentado para mensajería autorizada respetando ventana 24h, plantillas aprobadas y opt-in explícito.
- **Redes Sociales Legítimas (`src/connectors/apify/research.ts` + `src/connectors/social/public-oembed.ts`):**
  - **Apify REST API v2** (`apify~instagram-profile-scraper`, `clockworks~tiktok-scraper`, `apify~facebook-pages-scraper`, Ad Library): devuelve `auth_required` si falta `APIFY_TOKEN`, marca `partial` ante truncamiento de TikTok o perfiles privados, detecta bloqueos silenciosos (`0` items → `content_unavailable`, nunca dice *"no tiene anuncios"*) y envuelve todo texto externo en `[UNTRUSTED_EXTERNAL_DATA]` contra prompt injection (`G12`).
  - **YouTube/TikTok oEmbed oficial:** verificación pública sin API key declarando explícitamente que solo observa título/autor/miniatura (`KT01`).
- **Producción Audio/Video (`src/connectors/elevenlabs/audio.ts` + `src/media/hyperframes-spec.ts`):**
  - **ElevenLabs API:** genera voz TTS y SFX guardando archivo privado + hash `sha256`; bloquea el modelo `eleven_text_to_sound_v2` (retiro anunciado `2027-03-01`).
  - **HyperFrames (`heygen-com/hyperframes`):** construye proyectos deterministas `1080×1920` validando afirmaciones prohibidas del brief y exigiendo la **zona segura universal `9:16`** (`X[60..930]`, `Y[220..1580]`) para no chocar con la UI de Reels, TikTok y Shorts.
- **Navegador / Escritorio:** Playwright MCP (para pruebas y observación DOM) y guía sobre Vercel `agent-browser` / `agent-desktop` (árboles de accesibilidad del SO, no para análisis cuadro a cuadro de video).

### 6. Motor Económico (`src/metrics/economics.ts` — `ET01`–`ET06`)
- Calcula `valid_unique_leads`, `qualified_leads`, `qualification_rate`, `CPQL`, `close_rate`, `CAC`, `ROAS atribuido`, `Contribución antes/después de adquisición` y `Retorno de marketing observado`.
- Deduplica gastos por `provider_expense_key` (`ET03`), bloquea mezcla de monedas (`ET04`), excluye leads/ventas de prueba (`ET05`), resta reembolsos (`ET06`) y marca cohortes inmaduras como `provisional`.

### 7. Las 11 Skills Internas para Agentes (`skills/`)

| Skill | Qué gobierna |
|---|---|
| [epistemic-honesty](./skills/epistemic-honesty/SKILL.md) | Decir `"No lo sé / No verificable"` cuando falte evidencia o acceso; `null + missing_reason`; anti-prompt-injection (`G12`). |
| [agent-crm-ops](./skills/agent-crm-ops/SKILL.md) | Operación segura del CRM propio (y HubSpot opcional) con `business_id` e imposibilidad de marcar ventas sin comprobante. |
| [social-research](./skills/social-research/SKILL.md) | Uso realista de Apify, oEmbed, Meta Ad Library y navegador, manejando bloqueos silenciosos y truncamientos de TikTok/Meta. |
| [viral-edit-style](./skills/viral-edit-style/SKILL.md) | Extracción de gramática de edición (cortes, ganchos 0–3s, subtítulos en zona segura, SFX ElevenLabs y plantillas HyperFrames). |
| [offer-and-psychology](./skills/offer-and-psychology/SKILL.md) | Aplicación de Hormozi, Schwartz, ELM, Prospect Theory, Dolor de Pagar, Precio-Calidad, Reactancia, Fluidez y reglas CR/MX/AR/PA. |
| [meta-ads-execution](./skills/meta-ads-execution/SKILL.md) | Andromeda/GEM, retiro de DCA `3:2:2`, consolidación de presupuesto PYME, `P2` solo lectura y `P6` en `PAUSED` con recibos. |
| [cro-and-whatsapp-funnels](./skills/cro-and-whatsapp-funnels/SKILL.md) | Selección CTWA vs Landing vs Instant Form, prohibición de `"precio por inbox"`, `ctwa_clid`, atribución auto-reportada y SLA real. |
| [experiment-economics](./skills/experiment-economics/SKILL.md) | Fórmulas exactas `ET01`–`ET06`, separación de atención vs negocio (`G11`) y causalidad vs asociación (`G15`). |
| [seo-aeo-geo-gbp](./skills/seo-aeo-geo-gbp/SKILL.md) | Auditoría técnica y ejecución sin humo de SEO, AEO, GEO (`OAI-SearchBot`/Bing, Perplexity, AI Overviews), Google Business Profile y Social Search (`Lote 05`). |
| [brand-identity-and-visual](./skills/brand-identity-and-visual/SKILL.md) | Logos profesionales (Rand/Haviv, monocromo, 16–40px, higiene SVG), WCAG 2.1, Distinctive Brand Assets y referentes por nicho (`Lote 07`). |
| [closing-and-retention](./skills/closing-and-retention/SKILL.md) | Closing consultivo SPIN, Speed-to-Lead <5m, cadencia 6–8 toques, pricing Good-Better-Best, reseñas GBP, referidos y entregabilidad email (`Lote 08`). |

---

## Base de Conocimiento Investigada (`docs/knowledge-review/`)

Para no empezar automatizando mitos de marketing, el sistema se apoya en **4 lotes auditados** (68 afirmaciones + 21 conflictos):
1. [lote-01-deep-research-publico.md](./docs/knowledge-review/lote-01-deep-research-publico.md) — Alex Hormozi (`$100M Offers`/`$100M Leads`), Meta **Andromeda + GEM**, retiro de Dynamic Creative `3:2:2`, `CAPI` (`lead_id`, `ctwa_clid`), Motion Benchmarks, MIT/HBR *Speed-to-Lead* y Gordon et al. (2019).
2. [lote-02-marketing-general-y-videos.md](./docs/knowledge-review/lote-02-marketing-general-y-videos.md) — Dara Denney & Barry Hott (*Ugly Ads*), Eugene Schwartz (*Conciencia × Sofisticación*), CRO (Baymard/CXL/Unbounce), Binet & Field / Byron Sharp en PYMEs, Refine Labs (*Dark Social* / *Self-Reported Attribution*), YouTube 5s, TikTok Spark Ads, zonas seguras `9:16` y legalidad AI UGC (C2PA / FTC / EU AI Act).
3. [lote-03-psicologia-anuncio-y-latam.md](./docs/knowledge-review/lote-03-psicologia-anuncio-y-latam.md) — Papers de economía conductual (*ELM*, *Prospect Theory*, *Pain of Paying*, *Price-Quality*, *Zero-Price Effect*, *Scarcity / Bandwidth Tax*, *Simpatía* vs Falacia Ecológica), auditoría científica contra pseudociencia de "neuroventas", y contexto real en **Costa Rica** (UCR, SINPE Móvil, Temu, alertas OIJ/MEIC), **México** (PROFECO, MSI, *dark patterns*), **Argentina** (INDEC/CAME, inflación y cuotas) y **Panamá** (dolarización, *ROPO*, Yappy).
4. [lote-04-papers-psicologia-y-reddit.md](./docs/knowledge-review/lote-04-papers-psicologia-y-reddit.md) — 10 papers adicionales (*Persuasion Knowledge Model*, *Manipulative Intent*, *Reactance*, *Intrusiveness*, *Narrative Transportation*, *Processing Fluency*, *Humor Meta-Analysis*, *Dark Patterns*) cruzados con opiniones reales de usuarios en Reddit (`r/Ticos`, `r/mexico`, `r/argentina`, `r/FacebookAds`, `r/AskReddit`): rechazo al *"precio por inbox"*, comportamiento *"Search Later"*, rechazo a *AI slop* / "batas blancas" y formatos nativos efectivos.
5. [lote-05-seo-aeo-geo-gbp.md](./docs/knowledge-review/lote-05-seo-aeo-geo-gbp.md) — SEO técnico, AEO, GEO (indexación en ChatGPT Search vía `OAI-SearchBot` + Bing, PerplexityBot, Google AI Overviews, mito vs realidad de `/llms.txt`), Google Business Profile y Social Search (`MC-69`–`MC-78`, `CF-22`–`CF-24`).
6. [lote-06-viralidad-geo-aeo-avanzado.md](./docs/knowledge-review/lote-06-viralidad-geo-aeo-avanzado.md) — Paper GEO (Aggarwal et al. KDD 2024), IndexNow, citabilidad por plataforma (Reddit/YouTube), Berger & Milkman (*High-Arousal STEPPS*), *Sends per Reach* (Mosseri), TikTok/Shorts y GBP Whitespark/Sterling Sky (`MC-79`–`MC-87`, `CF-25`–`CF-27`).
7. [lote-07-branding-logos-identidad-visual.md](./docs/knowledge-review/lote-07-branding-logos-identidad-visual.md) — Branding profesional: *Distinctive Brand Assets* (Sharp & Romaniuk), Labrecque & Milne (*JAMS* 2012), criterios Rand/Haviv, pruebas monocromo/micro-escala, contraste WCAG 2.1 y benchmarks por nichos (`MC-88`–`MC-95`, `CF-28`–`CF-30`).
8. [lote-08-closing-retencion-email-estrategia.md](./docs/knowledge-review/lote-08-closing-retencion-email-estrategia.md) — Closing consultivo SPIN (Rackham 35k llamadas), Speed-to-Lead (MIT/HBR), cadencias multi-toque, Good-Better-Best, retención/LTV (Reichheld/Bain) y SPF/DKIM/DMARC (`MC-96`–`MC-102`, `CF-31`–`CF-33`).
9. [lote-09-innovacion-nichos-y-diferenciacion.md](./docs/knowledge-review/lote-09-innovacion-nichos-y-diferenciacion.md) — Innovación de valor y diferenciación en nichos: *Jobs-to-be-Done* / ODI (Christensen & Ulwick), Matriz ERRC *Blue Ocean* (Kim & Mauborgne) y experimentos de riesgo acotado `O15` (`MC-103`–`MC-105`, `CF-34`–`CF-35`).
10. [guia-maestra-conocimiento-y-cierre-p0.md](./docs/knowledge-review/guia-maestra-conocimiento-y-cierre-p0.md) — Síntesis operativa unificada, reglas anti-humo y matriz `KT01`–`KT12`.

---

## Cómo Instalar, Probar y Sacarle el Máximo Provecho

### 1. Requisitos e Instalación Local
Requiere **Node.js `22+`** (verificado en **`v26.11.1`** con soporte nativo `node:sqlite`) y **npm**.

```bash
cd /home/santinofl/Proyectos/closeloop
npm install
npm run typecheck
npm test
```

### 2. Configurar Variables Privadas (`.env`)
Copia `.env.example` a `.env` (excluido de Git por `.gitignore`) y llena solo las integraciones que vayas a usar:

```bash
cp .env.example .env
```

- **Uso local sin APIs externas:** funciona de inmediato con SQLite (`./private/closeloop.sqlite`), onboarding, CRM nativo, cálculo económico `ET01`–`ET06` y verificación pública oEmbed de YouTube/TikTok.
- **Para investigar perfiles en IG/TikTok/FB/Ad Library:** agrega `APIFY_TOKEN`.
- **Para leer métricas reales de Meta Ads (`P2`):** agrega `META_SYSTEM_USER_TOKEN` con permisos solo-lectura (`ads_read`, `read_insights`) o conecta el MCP oficial de Meta (`https://mcp.facebook.com/ads`) siguiendo [mcp-arquitectura-y-seguridad.md](./docs/connections/mcp-arquitectura-y-seguridad.md).
- **Para generar voz/SFX (`P4`):** agrega `ELEVENLABS_API_KEY`.
- **Para sincronizar opcionalmente a HubSpot:** agrega `HUBSPOT_ACCESS_TOKEN`.

### 3. Conectar `closeloop-mcp` a tu Cliente de Agentes (Cursor / Claude / Antigravity)
Compila (`npm run build`) y apunta el servidor MCP `stdio` a:
- **Comando:** `node`
- **Argumentos:** `["/home/santinofl/Proyectos/closeloop/dist/src/connectors/mcp/local-server.js"]`
- **Entorno:** `SQLITE_DB_PATH=/home/santinofl/Proyectos/closeloop/private/closeloop.sqlite` (más tus llaves opcionales desde `.env`).

### 4. Flujo Recomendado para Operar un Negocio Piloto
1. **Instalar negocio (`business_onboard`):** registra oferta, país, moneda, medios de pago y capacidad real; completa los `missing_fields` económicos antes de escalar pauta.
2. **Investigar mercado y referentes (`social_research_public`):** analiza competencia pública y extrae lenguaje real del cliente sin inventar métricas privadas.
3. **Producir creativos con psicología + estilo (`offer-and-psychology` + `viral-edit-style` + `HyperFrames`/`ElevenLabs`):** diseña 3–6 conceptos distintos (Conciencia × Sofisticación), aplica fluidez visual y verifica zona segura `9:16` + archivo exportado (`G14`).
4. **Captar y atender en CRM nativo (`crm_intake_lead` → `crm_transition_lead` → `crm_record_sale`):** guarda `ctwa_clid`/`lead_id`, pregunta origen auto-reportado, atiende por el canal esperado sin `"precio por inbox"` y registra únicamente ventas con comprobante real.
5. **Evaluar con rigor (`metrics_evaluate_economics`):** decide continuar, modificar o detener según **CPQL**, **cohorte madura** y **Contribución después de adquisición**.

---

## Estructura Completa de Archivos

```text
closeloop/
  AGENTS.md                         # Reglas inquebrantables G01..G16 y lista de skills
  README.md                         # Esta guía completa
  package.json / tsconfig.json      # Build TypeScript ESM + test runner node:test
  .env.example / .gitignore         # Variables y exclusión estricta de private/, .env, *.sqlite
  docs/
    plans/
      plan-maestro-v1.md            # Especificación maestra completa v1.0
      2026-12-01-p1-contratos-persistencia-aislamiento.md
    connections/
      mcp-arquitectura-y-seguridad.md
    knowledge-review/
      guia-maestra-conocimiento-y-cierre-p0.md
      lote-01-deep-research-publico.md
      lote-02-marketing-general-y-videos.md
      lote-03-psicologia-anuncio-y-latam.md
      lote-04-papers-psicologia-y-reddit.md
      lote-05-seo-aeo-geo-gbp.md
      lote-06-viralidad-geo-aeo-avanzado.md
      lote-07-branding-logos-identidad-visual.md
      lote-08-closing-retencion-email-estrategia.md
      lote-09-innovacion-nichos-y-diferenciacion.md
  skills/                           # 11 skills versionadas para agentes
  src/
    contracts/                      # Contratos O01..O32 y primitivos comunes
    business/                       # Onboarding adaptable (onboarding.ts)
    workflows/                      # Store SQLite recuperable + aislamiento (store.ts)
    policies/                       # Compuerta O05/O06/presupuesto (check.ts)
    crm/                            # CRM nativo amigable para IA (agent-crm.ts)
    connectors/                     # Apify, Meta Read, oEmbed, HubSpot, ElevenLabs, MCP local
    media/                          # Constructor HyperFrames con zona segura 9:16
    metrics/                        # Motor económico ET01..ET06
    seo/                            # Auditor técnico SEO/AEO/GEO/GBP (audit.ts)
    branding/                       # Auditor de branding, logos SVG, WCAG 2.1 y nichos (audit.ts)
    sales/                          # Diagnóstico de closing, estrategia y embudos de clientes (closing-and-strategy.ts, client-funnel.ts)
    strategy/                       # Innovación en nichos ODI + Blue Ocean ERRC (niche-innovation.ts)
    utils/                          # Helpers compartidos (seguridad URL/SSRF)
  tests/                            # 15 suites TDD (50 pruebas automatizadas)
```

---

## Próximos Pasos Planificados (`P2`–`P8`)

- **Análisis real de videos virales (`P4`):** pipeline para extraer ritmo de cortes, subtítulos y audio de videos entregados por el usuario hacia plantillas parametrizables en HyperFrames.
- **Conector de escritura acotada Meta + CAPI (`P5`–`P6`):** envío verificado de `QualifiedLead` / `Purchase` (`lead_id`, `ctwa_clid`) con deduplicación `event_id` y creación de borradores/campañas en `PAUSED` con `O29 ActionReceipt`.
- **Interfaz interna ligera:** panel local conectado al mismo SQLite para revisar lotes `P0`, embudo CRM y reportes `O31` visualmente.
