<div align="center">

<img src="./assets/hero.jpg" alt="CloseLoop Hero Banner" width="100%" />

<br /><br />

<img src="./assets/logo.svg" alt="CloseLoop Logo" width="76" height="76" />

# CloseLoop

### El sistema operativo local (cero humo) para llevar un negocio desde la idea hasta ventas verificables, marca profesional Anti-AI-Slop, cumplimiento legal/tributario y equipo calificado.

[![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-059669?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-10B981?style=for-the-badge&logo=typescript&logoColor=white)](./tsconfig.json)
[![Tests](https://img.shields.io/badge/Tests-58%2F58%20Passing-10B981?style=for-the-badge)](#)
[![MCP Server](https://img.shields.io/badge/MCP%20Tools-21%20Ready-F59E0B?style=for-the-badge&logoColor=black)](#-conectar-closeloop-a-tu-asistente-de-ia-claude--cursor--antigravity)
[![Subagentes](https://img.shields.io/badge/Subagentes-7%20Especialistas-065F46?style=for-the-badge)](#-subagentes-especialistas-listos-para-usar)
[![Skills](https://img.shields.io/badge/Skills-13%20Internas-047857?style=for-the-badge)](#-documentación-técnica-para-desarrolladores-y-agentes)
[![Regla G01-G16](https://img.shields.io/badge/Regla-Cero%20Humo%20G01--G16-022C22?style=for-the-badge)](./AGENTS.md)

[Diagnóstico de Etapas](#-en-qué-etapa-está-tu-negocio-hoy-diagnóstico-y-ruta-0--5) •
[Subagentes Listos](#-subagentes-especialistas-listos-para-usar) •
[Todo lo que hace](#-todo-lo-que-closeloop-puede-hacer-por-ti) •
[Instalación fácil](#-instalación-fácil-paso-a-paso-sin-ser-programador) •
[Conectar a tu IA](#-conectar-closeloop-a-tu-asistente-de-ia-claude--cursor--antigravity) •
[Referencia técnica](#-documentación-técnica-para-desarrolladores-y-agentes)

</div>

---

## 💡 ¿Por qué existe CloseLoop?

Casi todas las herramientas comerciales o prompts de IA cometen los mismos errores:
- Te entregan **páginas genéricas idénticas ("AI slop")** con textos vacíos (*"potencia tu negocio al siguiente nivel"*).
- Te celebran *likes* o vistas aunque tu negocio no sepa su **punto de equilibrio** ni haya cerrado una sola venta real.
- Inventan sueldos, proyecciones o métricas cuando falta información.

**CloseLoop** corre 100% en tu propia computadora con almacenamiento **SQLite privado por negocio (`business_id`)**, diagnostica exactamente **en qué etapa comercial estás**, activa **subagentes especialistas** y usa **21 herramientas verificadas** bajo reglas inquebrantables (`G01`–`G16`).

---

## 🧭 ¿En qué etapa está tu negocio hoy? (Diagnóstico y Ruta `0 → 5`)

No todas las empresas necesitan pautar anuncios o contratar personal el día 1. Ejecuta **`business_diagnose_stage_and_subagents`** y CloseLoop inspeccionará tu CRM en SQLite (o tus respuestas iniciales) para ubicarte en una de estas **6 etapas**, decirte qué herramienta usar ahora y darte los subagentes con el prompt listo:

```mermaid
flowchart LR
  S0["Etapa 0: Idea, 0->1 e Impuestos País"] --> S1["Etapa 1: CRM, Marca WCAG y Web Anti-Slop"]
  S1 --> S2["Etapa 2: Embudo 5 Etapas y Primeros Leads"]
  S2 --> S3["Etapa 3: Speed-to-Lead y Closing SPIN"]
  S3 --> S4["Etapa 4: CPQL, CAC Real y Escala"]
  S4 --> S5["Etapa 5: Talento Calificado y Expansión"]
```

| Etapa | Señal de que estás aquí | Qué herramientas MCP usar ahora | Subagente especialista listo |
|---|---|---|---|
| **Etapa 0 — Validación `0→1`, Impuestos y Nicho** | Aún estás montando el negocio desde 0, validando precios/costos o sin revisar leyes y portales fiscales del país. | `business_zero_to_one_plan`, `market_country_tax_and_laws`, `market_country_news_intel`, `niche_value_innovation` | **1. Validador `0→1` & Legal** + **2. Estratega ODI/ERRC** |
| **Etapa 1 — Alta en CRM, Branding y Web Anti-AI-Slop** | Ya tienes oferta válida, pero falta registro completo, identidad visual WCAG/SVG, web sin estética genérica o visibilidad en Google/Maps/ChatGPT. | `business_onboard`, `brand_identity_audit`, `seo_geo_audit`, `social_research_public` | **3. Director Marca & Anti-AI-Slop** + **4. Auditor SEO/GEO** |
| **Etapa 2 — Embudo y Primeros Leads Trazables** | Tu marca y oferta ya están sólidas, pero aún tienes `0` leads reales en el CRM o falta estructura para captarlos sin *"precio por inbox"*. | `funnel_design_client`, `growth_build_strategy`, `crm_intake_lead`, `social_research_public` | **5. Arquitecto de Embudos & CRO** |
| **Etapa 3 — Speed-to-Lead `≤ 5 min`, Closing y Caja** | Ya entran prospectos, pero hay leads en `received` sin respuesta, cotizaciones estancadas o `0` ventas con comprobante. | `sales_diagnose_closing`, `funnel_audit_and_board`, `crm_get_summary`, `crm_transition_lead`, `crm_record_sale` | **6. Closer SPIN & Rescate de Pipeline** |
| **Etapa 4 — Economía Real y Escala Validada** | Ya registras ventas verificadas (`O26`); toca medir CPQL, CAC y contribución neta en cohorte madura antes de escalar anuncios. | `metrics_evaluate_economics`, `meta_read_insights`, `growth_build_strategy`, `funnel_audit_and_board` | **7. Economista `ET01..ET06` & Escala** |
| **Etapa 5 — Equipo Calificado y Expansión de Nicho** | Tu demanda/capacidad comercial se satura y necesitas contratar closers, operación o marketing sin improvisar ni caer en entrevistas subjetivas. | `talent_search_jobs_and_profiles`, `talent_rank_candidates`, `niche_value_innovation`, `market_country_news_intel` | **7. Reclutador Estructurado (`Schmidt & Hunter`)** |

---

## 🤖 Subagentes Especialistas Listos para Usar

CloseLoop ya trae definidos **7 subagentes especialistas** (en código y en [docs/subagents/README.md](./docs/subagents/README.md)) con sus herramientas permitidas, skills asignadas y prompts listos:

1. **`subagent_validator_0_to_1` — Validador `0→1`, País y Legal/Impuestos:** revisa punto de equilibrio, medios locales y portales fiscales oficiales (**TRIBU-CR** en CR, **SAT** MX, **ARCA** AR, **DGI** PA, **DIAN** CO, **SII** CL, **AEAT** ES, **IRS** US).
2. **`subagent_niche_strategist` — Estratega de Nicho (`ODI + Blue Ocean ERRC`):** puntúa dolores reales del mercado, detecta qué eliminar/elevar/crear y arma pruebas acotadas de riesgo.
3. **`subagent_brand_anti_slop` — Director de Branding WCAG y Web Anti-AI-Slop:** valida contraste **WCAG 2.1**, SVG/monocromo `32px`, tokens CSS y limpia 8 señales de páginas genéricas de IA (`slop_audit`).
4. **`subagent_seo_geo_auditor` — Auditor SEO, Google Maps (`GBP`) y ChatGPT (`GEO`):** audita indexación real (`Googlebot`, `Bingbot`, `OAI-SearchBot`, `PerplexityBot`), `JSON-LD` y enlaces con UTM.
5. **`subagent_funnel_architect` — Arquitecto de Embudos y CRO:** diseña embudos de 5 etapas (`WhatsApp`, `Landing + VSL`, `Citas` o `E-commerce`), detecta fugas y calcula el `highest_leverage_fix`.
6. **`subagent_closer_pipeline` — Especialista en Closing SPIN y Rescate:** vigila el **Speed-to-Lead `≤ 5 min`**, redacta seguimiento sin presión y exige comprobante antes de registrar `Sale`.
7. **`subagent_growth_economist_and_talent` — Economista de Escala y Reclutador:** audita **CPQL / CAC / contribución neta**, busca vacantes/perfiles en bolsas públicas o **LinkedIn** (vía `APIFY_TOKEN`) y rankea candidatos `0–100` con prueba práctica (*work sample*).

> 💡 **Atajo instantáneo:** llama a `business_diagnose_stage_and_subagents` pasando tu `business_id` (o tu país/nicho si aún estás en idea) y recibirás **los 7 prompts ya rellenados con los datos de tu negocio**, priorizados por tu etapa actual.

---

## 🚀 Todo lo que CloseLoop puede hacer por ti

| Área del negocio | Qué resuelve exactamente |
|---|---|
| **🧭 Diagnóstico de Etapa & Subagentes** | Lee tu estado real en SQLite (`O01..O27`) o respuestas rápidas para decirte **en qué fase (`0..5`) estás**, qué herramientas MCP ejecutar ahora y darte subagentes listos. |
| **⚖️ Impuestos, Portales Oficiales y Leyes (`8 países`)** | Consulta portales oficiales y requisitos por país y nicho (**CR:** TRIBU-CR `ovitribucr.hacienda.go.cr` / Hacienda / SCIJ / CCSS; **MX:** SAT / DOF / IMSS; **AR:** ARCA / Boletín Oficial; **PA:** DGI e-Tax / PanamáEmprende; **CO:** DIAN / RUES; **CL:** SII / Ley Chile; **ES:** AEAT / BOE; **US:** IRS / SBA) con guardia SSRF y `G12`. |
| **🌱 Lanzamiento de Negocio desde 0 (`0→1`)** | Calcula margen unitario, **sensibilidad de punto de equilibrio** (`-15%` precio, `+20%` costo variable, meta de ganancia mensual), precios *Good-Better-Best*, pagos locales (SINPE Móvil, MSI/SPEI, Mercado Pago, Yappy, PSE, Bizum) y plan Semana 1–4. |
| **📰 Noticias y Pulso Económico por País** | Consulta prensa económica líder por país vía `Google News RSS` o RSS autorizado, extrae temas clave (`signal_themes`: pagos/fintech, macro/inflación, pymes, regulación, empleo) y neutraliza texto externo (`G12`). |
| **👔 Talento Calificado & LinkedIn** | Busca vacantes en APIs sin llave (**Remotive, Arbeitnow, Greenhouse, Lever**) y perfiles/empleos en **LinkedIn / Indeed / Computrabajo** (con `APIFY_TOKEN`; devuelve `auth_required` sin evasión si falta), deduplica, extrae sueldos/skills literales y rankea candidatos `0–100` con entrevista estructurada y *work sample*. |
| **🎨 Marca WCAG 2.1 y Detector Web Anti-AI-Slop** | Audita paletas, SVG limpio (monocromo y `32px`), 8 nichos reconocibles, genera tokens CSS accesibles y detecta **8 clichés automáticos de webs IA** (*eyebrows* en mayúsculas, orbes púrpura radiales, texto degradado, 3 tarjetas idénticas, emojis como iconos, clichés verbales ES/EN, placeholders y cifras falsas `99.99%`). |
| **🔎 Google, Maps y Buscadores IA (`SEO / AEO / GEO`)** | Inspecciona SSR vs SPA vacía, `robots.txt` (`Googlebot`, `Bingbot`, `OAI-SearchBot`, `PerplexityBot` vs `GPTBot`), `JSON-LD`, métricas GEO KDD 2024, `Google Business Profile` + UTMs y entrega plan ordenado con snippets listos. |
| **🕵️ Competencia Social, Video Viral y Meta Ads** | Analiza perfiles/anuncios públicos (Apify + `Meta Ad Library`) y metadatos YouTube/TikTok (`oEmbed`) con detección de hooks, lectura **Meta Graph v26.0** (`P2` solo lectura) y guiones/zonas seguras `9:16` HyperFrames + ElevenLabs. |
| **🛠️ Embudos, Closing SPIN, CRM y Contabilidad Real** | Diseña embudos de 5 etapas, arma tablero Kanban sin PII, mide **Speed-to-Lead**, entrega guiones de rescate sin presión, plan a 90 días, y calcula **CPQL, CAC, ROAS atribuido y contribución neta real (`ET01`–`ET06`)**. |

> **Regla Anti-Humo (`G01`–`G16`):** si falta un dato, CloseLoop marca `null` + `missing_reason`; nunca registra una venta sin comprobante (`AT18`); nunca mezcla negocios (`G01`); nunca evade logins ni CAPTCHAs (`G08`).

---

## 💬 Qué puedes pedirle hoy mismo (ejemplos listos)

- **Etapa 0 (Idea & País):** *"Diagnostica en qué etapa estoy: quiero abrir una clínica dental en Costa Rica (`CR`), precio \$150, costo variable \$45, fijos \$3,500/mes. Revisa TRIBU-CR / SCIJ / CCSS, punto de equilibrio y qué subagente debo activar primero."*
- **Etapa 1 (Web Anti-AI-Slop & SEO):** *"Audita este HTML de mi landing con `brand_identity_audit` y `seo_geo_audit`: detecta cualquier señal AI-slop, verifica WCAG AA, `OAI-SearchBot` y dame los tokens CSS corregidos."*
- **Etapa 2–3 (Embudo & Closing):** *"Diseña el embudo para `biz_clinica`, revisa en qué paso se fugan los leads en mi CRM y dime qué mensajes de rescate enviar hoy sin presionar."*
- **Etapa 4–5 (Escala & Talento):** *"Evalúa con `metrics_evaluate_economics` si ya puedo escalar anuncios, y búscame candidatos para Closer B2B en bolsas públicas y LinkedIn con rúbrica 0–100."*

---

## 🧭 Instalación fácil paso a paso (sin ser programador)

Corre en **Windows, Mac o Linux**. Todo vive privado en tu equipo y **no necesitas ninguna API de pago** para usar el núcleo (diagnóstico de etapa, impuestos/leyes por país, planificador 0→1, talento público, CRM SQLite, embudos, closing, branding/anti-slop, auditor SEO/GEO, innovación y contabilidad).

### Paso 1 — Instala Node.js (solo una vez)
Descarga **Node.js LTS (v22 o superior)** desde 👉 **[nodejs.org](https://nodejs.org/)** e instálalo.

### Paso 2 — Descarga CloseLoop
- **Sin comandos:** haz clic en **`<> Code` → `Download ZIP`** arriba en GitHub y descomprímelo.
- **Con Git:**
  ```bash
  git clone https://github.com/santinofuentesAI/closeloop.git
  ```

### Paso 3 — Instala y verifica todo en tu máquina
Dentro de la carpeta `closeloop`, ejecuta en Terminal o PowerShell:

```bash
npm install
npm run build
npm test
```

Si ves **`pass 58`** y **`fail 0`**, todo está instalado, compilado y verificado al 100%.

### Paso 4 (Opcional) — Llaves externas solo si las usas
```bash
cp .env.example .env
```
*(En PowerShell: `copy .env.example .env`)* — Llena solo lo que necesites: `APIFY_TOKEN` (redes/Meta Ad Library/LinkedIn), `META_SYSTEM_USER_TOKEN` (lectura Meta Ads), `ELEVENLABS_API_KEY` (voz/SFX) o `HUBSPOT_ACCESS_TOKEN`. Ni `.env` ni `private/` (tu SQLite) se suben jamás a GitHub.

---

## 🤖 Conectar CloseLoop a tu Asistente de IA (Claude / Cursor / Antigravity)

Agrega este servidor MCP local (sustituyendo `/RUTA/COMPLETA/A/closeloop` por la ubicación real en tu computadora):

```json
{
  "mcpServers": {
    "closeloop": {
      "command": "node",
      "args": ["/RUTA/COMPLETA/A/closeloop/dist/src/connectors/mcp/local-server.js"],
      "env": {
        "SQLITE_DB_PATH": "/RUTA/COMPLETA/A/closeloop/private/closeloop.sqlite"
      }
    }
  }
}
```

---

## 📚 Documentación Técnica (para desarrolladores y agentes)

<details>
<summary><strong>1. Estado del Proyecto por Fases (Verificado al 2026-12-06)</strong></summary>

| Fase | Alcance | Estado real hoy | Evidencia en el repo |
|---|---|---|---|
| **P0 — Conocimiento** | Corpus público auditado (Hormozi, Meta 2026, YouTube/TikTok/CRO, 18+ papers, 8 países, Reddit, SEO/AEO/GEO/GBP, Viralidad & KDD 2024, Branding/Logos, Closing/Retención, ODI/ERRC, Talento, Impuestos/Leyes & Negocio 0-a-1) | **Completado en corpus público** (111 afirmaciones `MC-01`–`MC-111`, 37 conflictos `CF-01`–`CF-37`) | `docs/knowledge-review/` + `tests/knowledge/kt-baseline.test.ts` |
| **P1 — Contratos, Diagnóstico y SQLite** | 32 esquemas `O01`–`O32` (`zod`), almacenamiento `node:sqlite`, aislamiento por negocio, onboarding, lanzamiento 0-a-1 y diagnóstico `Etapa 0..5` + subagentes | **Implementado y verificado** | `src/contracts/`, `src/workflows/store.ts`, `src/business/` |
| **P2 — Meta Lectura y Políticas** | Compuerta `O05`/`O06`, Meta Graph `v26.0` solo-lectura (`/insights`, `/me/adaccounts`) + guía MCP oficial | **Código base + pruebas mockeadas listos** *(pendiente token real)* | `src/policies/check.ts`, `src/connectors/meta/read.ts`, `docs/connections/` |
| **P3 — Investigación Social** | Conectores Apify (`IG`, `TT`, `FB`, `Meta Ad Library`) + oEmbed (`YT`/`TT`) con sanitización `G12` | **Código base + pruebas mockeadas listos** *(pendiente `APIFY_TOKEN`)* | `src/connectors/apify/research.ts`, `src/connectors/social/public-oembed.ts` |
| **P4 — Producción Audio/Video** | ElevenLabs TTS/SFX (bloqueando `eleven_text_to_sound_v2`) + HyperFrames `9:16` con zonas seguras, contraste WCAG y política anti-watermark | **Base implementada y probada** *(pendiente `ELEVENLABS_API_KEY` y render MP4 live)* | `src/connectors/elevenlabs/audio.ts`, `src/media/hyperframes-spec.ts` |
| **P5 — CRM, Embudos, Talento, País/Leyes, Anti-Slop y Economía** | CRM SQLite, HubSpot v3 opcional, motor `ET01`–`ET06`, SEO/GEO, Branding & **Anti-AI-Slop Web**, Closing SPIN, Embudos, ODI/ERRC, Talento/LinkedIn, Portales Tributarios/Leyes (TRIBU-CR, SAT, ARCA, etc.), Noticias RSS, Subagentes y servidor MCP (`21` tools) | **Implementado y verificado** *(58/58 tests en 15 suites)* | `src/crm/`, `src/metrics/`, `src/seo/`, `src/branding/`, `src/sales/`, `src/strategy/`, `src/talent/`, `src/market/`, `src/connectors/mcp/`, `docs/subagents/` |
| **P6–P8 — Escritura Meta y Piloto** | Escrituras acotadas en `PAUSED`, CAPI live (`ctwa_clid`/`lead_id`), piloto comercial real | **Planificado** | [plan-maestro-v1.md](./docs/plans/plan-maestro-v1.md) |

</details>

<details>
<summary><strong>2. Las 21 Herramientas MCP de <code>closeloop-mcp</code></strong></summary>

| Herramienta MCP | Función y valor clave |
|---|---|
| `business_diagnose_stage_and_subagents` | Diagnostica la etapa exacta del negocio (`Etapa 0..5`) leyendo SQLite real (o respuestas iniciales), recomienda herramientas MCP inmediatas y devuelve 7 subagentes con prompt rellenado. |
| `market_country_tax_and_laws` | Consulta portales tributarios y leyes vigentes (**TRIBU-CR / OVi Hacienda / SCIJ / CCSS en CR**, SAT MX, ARCA AR, DGI PA, DIAN CO, SII CL, AEAT ES, IRS US), pasos iniciales, chequeos por nicho e inspección SSRF-safe + `G12`. |
| `business_zero_to_one_plan` | Planifica negocios 0→1 por país: punto de equilibrio, **matriz de sensibilidad**, precios *Good-Better-Best*, hoja tributaria/legal país y plan Semana 1–4. |
| `business_onboard` | Da de alta negocio, marca, presencia digital y oferta preservando faltantes (`G04`); devuelve `countryMarketHint` y `recommendedNextMcpTools`. |
| `market_country_news_intel` | Catálogo curado de medios económicos y reguladores en 8 países, Google News RSS (`G12`), **extracción de temas clave** (`signal_themes`) y búsquedas sugeridas. |
| `talent_search_jobs_and_profiles` | Busca vacantes/perfiles en Remotive, Arbeitnow, Greenhouse, Lever y LinkedIn/Indeed vía `APIFY_TOKEN` (`auth_required` si falta); **deduplica vacantes**, filtra `exclude_keywords` y resume **skills/salarios explícitos**. |
| `talent_rank_candidates` | Rankea candidatos `0–100` sin inventar experiencia (`null`), genera entrevista estructurada + *work sample* y entrega **checklist de verificación + comparativa Tier A (`#1 vs #2`)**. |
| `crm_get_summary` | Resumen seguro aislado por `business_id` sin PII cruda; incluye **conteo sin responder, desglose por fuente y próximos pasos recomendados**. |
| `crm_intake_lead` | Registra leads de forma idempotente (`AT08`) con atribución auto-reportada y calcula **`sla_deadline_note`** según el SLA real (`<= 5 min`). |
| `crm_transition_lead` | Actualiza estado con evidencia e idempotencia, acepta **`qualification_notes`** y advierte al pasar a `'won'` si falta `crm_record_sale` (`AT18`). |
| `crm_record_sale` | Registra venta verificada (`O26`) rechazando inferencias de chat (`AT18`) y devuelve **`sale_unit_economics`** al instante. |
| `social_research_public` | Consulta perfiles/anuncios (Apify) o metadatos YouTube/TikTok (oEmbed) con **`content_pattern_diagnostics`** (`G12`/`KT01`). |
| `meta_read_insights` | Lee insights de Meta Ads en modo **solo lectura** (`P2`) y calcula **`diagnostics_summary`** (`spend`, `clicks`, `CTR/CPC` + recordatorio `G11`). |
| `metrics_evaluate_economics` | Calcula CPQL, CAC, ROAS atribuido, contribución y retorno (`ET01`–`ET06`) con **`verdict_and_next_steps`**. |
| `seo_geo_audit` | Audita SEO técnico, AEO, GEO (`OAI-SearchBot`/Bing/Perplexity/AIO) y GBP; genera **`priority_action_plan`** ordenado con snippets listos. |
| `brand_identity_audit` | Audita contraste WCAG 2.1, SVG/monocromo/32px, DBAs, 8 nichos y **detector Anti-AI-Slop Web (`slop_audit` sobre HTML o URL)**; entrega **tokens CSS accesibles**. |
| `sales_diagnose_closing` | Mide Speed-to-Lead (`p50`/`p90`), tasas por etapa y cotizaciones estancadas; incluye **plantillas de rescate sin presión**. |
| `growth_build_strategy` | Calcula CAC máximo de equilibrio, *Good-Better-Best*, closing SPIN, entregabilidad email y **plan de prioridades a 90 días**. |
| `funnel_design_client` | Diseña embudo de 5 etapas por arquetipo y entrega **`copy_and_tracking_spec`** (UTMs, `source_ids` y SLA). |
| `funnel_audit_and_board` | Audita fugas por etapa, tablero Kanban sin PII, atribución por fuente y destaca el **`highest_leverage_fix`**. |
| `niche_value_innovation` | Puntúa ODI + Matriz ERRC (*Blue Ocean*), crea borrador `O15` acotado y redacta **posicionamiento + preguntas de validación**. |

</details>

<details>
<summary><strong>3. Las 13 Skills Internas y 7 Playbooks de Subagentes</strong></summary>

- **Playbooks de Subagentes:** [docs/subagents/README.md](./docs/subagents/README.md)

| Skill | Especialidad |
|---|---|
| [epistemic-honesty](./skills/epistemic-honesty/SKILL.md) | Decir `"No lo sé / No verificable"`, `null + missing_reason`, anti-prompt-injection (`G12`). |
| [agent-crm-ops](./skills/agent-crm-ops/SKILL.md) | Operación del CRM propio con `business_id` y ventas verificables (`AT18`). |
| [social-research](./skills/social-research/SKILL.md) | Uso realista de Apify, oEmbed, Meta Ad Library y navegador. |
| [viral-edit-style](./skills/viral-edit-style/SKILL.md) | Berger STEPPS, *Sends per Reach*, TikTok/Shorts, ElevenLabs, HyperFrames y *Social Search*. |
| [offer-and-psychology](./skills/offer-and-psychology/SKILL.md) | Hormozi, Schwartz, ELM, economía conductual, ODI/ERRC y reglas CR/MX/AR/PA. |
| [meta-ads-execution](./skills/meta-ads-execution/SKILL.md) | Andromeda/GEM, retiro de DCA `3:2:2`, consolidación PYME, `P2` lectura y `P6` en `PAUSED`. |
| [cro-and-whatsapp-funnels](./skills/cro-and-whatsapp-funnels/SKILL.md) | Arquetipos de embudo, CTWA vs Landing vs Form, prohibición de `"precio por inbox"` y SLA. |
| [experiment-economics](./skills/experiment-economics/SKILL.md) | Fórmulas `ET01`–`ET06`, separación de atención vs negocio (`G11`) y causalidad (`G15`). |
| [seo-aeo-geo-gbp](./skills/seo-aeo-geo-gbp/SKILL.md) | SEO técnico, AEO, GEO (`OAI-SearchBot`/Bing/IndexNow, KDD 2024), GBP y *Social Search*. |
| [brand-identity-and-visual](./skills/brand-identity-and-visual/SKILL.md) | Logos (Rand/Haviv, monocromo, 16–40px, SVG), WCAG 2.1, DBAs y 8 nichos. |
| [anti-ai-slop-web](./skills/anti-ai-slop-web/SKILL.md) | Diseño web/landings **anti-AI-slop** (ban list visual/copy, 2-pass art direction y gate `brand_identity_audit`). |
| [closing-and-retention](./skills/closing-and-retention/SKILL.md) | Closing SPIN, Speed-to-Lead, cadencias 6–8 toques, *Good-Better-Best*, reseñas GBP y SPF/DKIM/DMARC. |
| [talent-market-and-launch](./skills/talent-market-and-launch/SKILL.md) | Talento (`Schmidt & Hunter` / LinkedIn + APIs), impuestos/leyes (TRIBU-CR/SAT/ARCA/etc.), noticias país y lanzamiento `0->1`. |

</details>

<details>
<summary><strong>4. Base de Conocimiento (<code>docs/knowledge-review/</code>) y Estructura del Proyecto</strong></summary>

1. [lote-01-deep-research-publico.md](./docs/knowledge-review/lote-01-deep-research-publico.md) — Hormozi, Meta Andromeda/GEM, CAPI, Speed-to-Lead, Gordon et al.
2. [lote-02-marketing-general-y-videos.md](./docs/knowledge-review/lote-02-marketing-general-y-videos.md) — Ugly Ads, Schwartz, CRO, Dark Social, zonas seguras `9:16`, AI UGC/C2PA.
3. [lote-03-psicologia-anuncio-y-latam.md](./docs/knowledge-review/lote-03-psicologia-anuncio-y-latam.md) — Economía conductual y contexto real CR, MX, AR y PA.
4. [lote-04-papers-psicologia-y-reddit.md](./docs/knowledge-review/lote-04-papers-psicologia-y-reddit.md) — 10 papers (PKM, Reactancia, Transporte Narrativo, Fluidez, Humor, Dark Patterns) + Reddit.
5. [lote-05-seo-aeo-geo-gbp.md](./docs/knowledge-review/lote-05-seo-aeo-geo-gbp.md) — SEO, AEO, GEO (`OAI-SearchBot`, Bing, Perplexity, AI Overviews, `/llms.txt`), GBP y *Social Search*.
6. [lote-06-viralidad-geo-aeo-avanzado.md](./docs/knowledge-review/lote-06-viralidad-geo-aeo-avanzado.md) — Paper GEO (KDD 2024), IndexNow, Reddit/YouTube, Berger STEPPS, *Sends per Reach*, TikTok/Shorts y GBP Whitespark/Sterling Sky.
7. [lote-07-branding-logos-identidad-visual.md](./docs/knowledge-review/lote-07-branding-logos-identidad-visual.md) — *Distinctive Brand Assets*, Labrecque & Milne (*JAMS*), Rand/Haviv, WCAG 2.1 y 8 nichos.
8. [lote-08-closing-retencion-email-estrategia.md](./docs/knowledge-review/lote-08-closing-retencion-email-estrategia.md) — SPIN Selling, MIT/HBR Speed-to-Lead, *Good-Better-Best*, Retención/LTV y SPF/DKIM/DMARC.
9. [lote-09-innovacion-nichos-y-diferenciacion.md](./docs/knowledge-review/lote-09-innovacion-nichos-y-diferenciacion.md) — JTBD / ODI (Christensen & Ulwick), *Blue Ocean* ERRC y riesgo acotado `O15`.
10. [lote-10-talento-noticias-pais-y-negocio-cero.md](./docs/knowledge-review/lote-10-talento-noticias-pais-y-negocio-cero.md) — Selección estructurada (*Schmidt & Hunter*), APIs públicas/LinkedIn, impuestos/leyes (TRIBU-CR/SAT/ARCA/etc.), medios por país y finanzas `0 -> 1`.
11. [guia-maestra-conocimiento-y-cierre-p0.md](./docs/knowledge-review/guia-maestra-conocimiento-y-cierre-p0.md) — Síntesis operativa y matriz `KT01`–`KT12`.

```text
closeloop/
  assets/                           # Hero banner + Logo SVG (color y monocromo)
  AGENTS.md                         # Reglas inquebrantables G01..G16
  README.md                         # Guía principal orientada por etapas de negocio
  package.json / tsconfig.json      # TypeScript ESM + test runner node:test
  .env.example / .gitignore         # Variables y exclusión estricta de private/, .env, *.sqlite
  docs/
    knowledge-review/               # Corpus auditado P0-01..P0-10
    subagents/                      # 7 playbooks de subagentes especialistas listos
  skills/                           # 13 skills versionadas para agentes
  src/
    contracts/                      # Contratos O01..O32 y primitivos comunes
    business/                       # Onboarding, planificador 0-a-1 y diagnóstico Etapa 0..5 + subagentes
    workflows/                      # Store SQLite recuperable + aislamiento (store.ts)
    policies/                       # Compuerta O05/O06/presupuesto (check.ts)
    crm/                            # CRM nativo amigable para IA (agent-crm.ts)
    connectors/                     # Apify, Meta Read, oEmbed, HubSpot, ElevenLabs, MCP local (21 tools)
    media/                          # Constructor HyperFrames con zona segura 9:16 y WCAG
    metrics/                        # Motor económico ET01..ET06
    seo/                            # Auditor técnico SEO/AEO/GEO/GBP (audit.ts)
    branding/                       # Auditor de branding, logos SVG, WCAG 2.1, Anti-AI-Slop y nichos
    sales/                          # Diagnóstico de closing, estrategia y embudos de clientes
    strategy/                       # Innovación en nichos ODI + Blue Ocean ERRC
    talent/                         # Búsqueda en bolsas/LinkedIn + ranking estructurado (recruiting.ts)
    market/                         # Noticias económicas, impuestos (TRIBU-CR/SAT/etc.) y leyes por país
    utils/                          # Helpers compartidos (seguridad URL/SSRF)
  tests/                            # 15 suites TDD (58 pruebas automatizadas)
```

</details>

---

### Comandos rápidos de verificación

```bash
npm run typecheck   # Verifica tipos estrictos TypeScript
npm test            # Compila y ejecuta las 58 pruebas automatizadas
npm run mcp:start   # Inicia el servidor MCP local por stdio
```
