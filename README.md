<div align="center">

<img src="./assets/hero.jpg" alt="CloseLoop Hero Banner" width="100%" />

<br /><br />

<img src="./assets/logo.svg" alt="CloseLoop Logo" width="76" height="76" />

# CloseLoop

### El sistema operativo local (sin humo) para montar un negocio desde 0, consultar impuestos y leyes reales por país, construir marca y web Anti-AI-Slop, atraer demanda, contratar talento calificado y cerrar ventas verificables.

[![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-059669?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-10B981?style=for-the-badge&logo=typescript&logoColor=white)](./tsconfig.json)
[![Tests](https://img.shields.io/badge/Tests-56%2F56%20Passing-10B981?style=for-the-badge)](#)
[![MCP Tools](https://img.shields.io/badge/MCP%20Tools-20%20Ready-F59E0B?style=for-the-badge&logoColor=black)](#-conectar-closeloop-a-tu-asistente-de-ia-claude--cursor--antigravity)
[![Skills](https://img.shields.io/badge/Skills-13%20Internas-047857?style=for-the-badge)](#-documentación-técnica-para-desarrolladores-y-agentes)
[![Regla G01-G16](https://img.shields.io/badge/Regla-Cero%20Humo%20G01--G16-022C22?style=for-the-badge)](./AGENTS.md)

[¿Qué puede hacer ahora?](#-qué-puede-hacer-closeloop-hoy-de-0-a-empresa-operativa) •
[Flujo completo](#-ciclo-completo-en-closeloop) •
[Casos de uso reales](#-ejemplos-reales-de-lo-que-puedes-pedirle) •
[Instalación fácil](#-instalación-fácil-paso-a-paso-sin-ser-programador) •
[Conectar a tu IA](#-conectar-closeloop-a-tu-asistente-de-ia-claude--cursor--antigravity) •
[Referencia técnica](#-documentación-técnica-para-desarrolladores-y-agentes)

</div>

---

## 🎯 ¿Qué puede hacer CloseLoop hoy? (De 0 a Empresa Operativa)

Casi todas las herramientas de marketing o IA hacen una de dos cosas mal: te sueltan consejos genéricos de plantilla (*"potencia tu negocio"*) o inventan proyecciones alegres con *likes* y vistas que no pagan la nómina.

**CloseLoop** reúne en tu propia computadora —bajo tu control y con base de datos privada **SQLite** aislada por negocio— **el ciclo completo para validar legal y financieramente un negocio desde 0, crear su identidad y web Anti-AI-Slop, atraer demanda orgánica/paga, contratar al equipo correcto y medir ventas reales en caja**:

> **Promesa Anti-Humo (`G01`–`G16`):**
> - Si falta un costo, un precio, un permiso tributario o el acceso a una red/portal, CloseLoop responde explícitamente `null` + `missing_reason` (**nunca rellena vacíos con estimaciones inventadas**).
> - Nunca marca una venta por un *"me interesa"* en WhatsApp (`AT18`); exige comprobante verificable (`confirmation_basis`).
> - Nunca evade logins, muros anti-bot ni CAPTCHAs (`G08`): devuelve `auth_required` transparente cuando un portal o API requiere sesión o token (`APIFY_TOKEN`, `META_SYSTEM_USER_TOKEN`).

---

## 🔄 Ciclo completo en CloseLoop

```mermaid
flowchart LR
  A["0. Impuestos, Leyes, Noticias y Plan (0 -> 1)"] --> B["1. Diferenciación ODI + Blue Ocean"]
  B --> C["2. Marca, Logos WCAG y Web Anti-AI-Slop"]
  C --> D["3. Google, Maps, ChatGPT (GEO) y Social"]
  D --> E["4. Embudo, Speed-to-Lead y Closing SPIN"]
  E --> F["5. CRM SQLite, CPQL / CAC y Ventas Reales"]
  F --> G["6. Talento Calificado (LinkedIn + Bolsas)"]
  G -.-> A
```

---

## 🧩 Mapa Completo de Capacidades

| Pilar | ¿Qué hace exactamente por ti? | Herramientas MCP clave |
|---|---|---|
| **1. Impuestos, Portales Tributarios y Leyes por País/Nicho** | Consulta los **portales oficiales de impuestos y legislación vigente en 8 países** —incluyendo **TRIBU-CR / OVi Hacienda (`ovitribucr.hacienda.go.cr`), SCIJ y CCSS en Costa Rica**, **SAT/DOF en México**, **ARCA en Argentina**, **DGI e-Tax en Panamá**, **DIAN en Colombia**, **SII/Ley Chile en Chile**, **AEAT/BOE en España** e **IRS/SBA en EE. UU.**—, lista pasos iniciales (ej. Tico Factura `.p12`, CIIU, IVA/Renta), verifica requisitos específicos de tu nicho (salud, alimentos, ecommerce, servicios, construcción) e inspecciona páginas/avisos públicos oficiales con guardia SSRF y `G12` (siempre recomendando validar con CPA/abogado). | `market_country_tax_and_laws` |
| **2. Lanzar un Negocio desde 0 (`0 -> 1`) y Noticias País** | Calcula margen unitario, **sensibilidad de punto de equilibrio** (`-15%` precio, `+20%` costo variable, meta de ganancia mensual), precios **Good-Better-Best**, medios de pago locales (SINPE Móvil, MSI/SPEI, Mercado Pago, Yappy, PSE, Bizum, etc.), consulta medios económicos por país en vivo (`Google News RSS`) extrayendo temas clave (`signal_themes`) y arma plan Semana 1–4. | `business_zero_to_one_plan`, `market_country_news_intel`, `business_onboard` |
| **3. Talento Calificado y LinkedIn** | Busca vacantes/perfiles en APIs públicas sin llave (**Remotive, Arbeitnow, Greenhouse, Lever**) y en **LinkedIn / Indeed / Computrabajo** (vía `APIFY_TOKEN`, devolviendo `auth_required` si falta), deduplica ofertas, filtra por `exclude_keywords`, extrae skills/salarios explícitos y rankea candidatos `0–100` con checklist de verificación, comparativa Tier A, entrevista estructurada y prueba práctica (*work sample*). | `talent_search_jobs_and_profiles`, `talent_rank_candidates` |
| **4. Nicho Ganador e Innovación (`ODI + ERRC`)** | Puntúa dolores reales con fórmula **Ulwick ODI**, arma Matriz **Blue Ocean ERRC** (*Eliminar / Reducir / Elevar / Crear*), redacta borrador de posicionamiento + preguntas de validación y crea experimento `O15` con presupuesto acotado al riesgo. | `niche_value_innovation` |
| **5. Branding Profesional y Auditor Anti-AI-Slop** | Evalúa contraste **WCAG 2.1**, SVG vectorial (sin XSS ni mapa de bits incrustado), legibilidad en monocromo/avatar `32–40px`, 8 nichos reconocibles, genera tokens CSS accesibles y detecta **8 señales de webs genéricas "AI slop"** (`ALL-CAPS eyebrows`, orbes púrpura, texto degradado, grillas repetidas de 3 tarjetas, emojis UI, buzzwords ES/EN, placeholders y cifras inventadas). | `brand_identity_audit` |
| **6. Google, Maps y Buscadores IA (`SEO / AEO / GEO`)** | Inspecciona HTML SSR vs SPA vacía, `robots.txt` separando `Googlebot`, `Bingbot`, `OAI-SearchBot` y `PerplexityBot` de `GPTBot`, `JSON-LD`, señales del paper KDD 2024 GEO, `Google Business Profile` + UTMs y entrega plan de acción ordenado con snippets listos. | `seo_geo_audit` |
| **7. Competencia Social, Video Viral y Meta Ads** | Consulta perfiles públicos y anuncios activos en Meta Ad Library (`APIFY_TOKEN`) o videos públicos (`youtube_oembed`, `tiktok_oembed`) con cerco anti-prompt-injection (`G12`), lectura de **Meta Graph v26.0** con CTR/CPC diagnóstico (`P2` solo lectura) y guías **HyperFrames `9:16` / ElevenLabs**. | `social_research_public`, `meta_read_insights` |
| **8. Embudos por Cliente, Closing SPIN y CRM Propio** | Diseña embudos de 5 etapas por arquetipo (`WhatsApp CTWA`, `Landing + llamada`, `Formulario a cita`, `E-commerce`), detecta fugas y **acción de mayor palanca (`highest_leverage_fix`)**, tablero Kanban sin PII, mide **Speed-to-Lead** (`p50`/`p90`), entrega guiones de rescate sin presión, plan a 90 días y registra leads/ventas reales en SQLite. | `funnel_design_client`, `funnel_audit_and_board`, `sales_diagnose_closing`, `growth_build_strategy`, `crm_*` |
| **9. Economía Real y Contabilidad Anti-Vanidad** | Calcula **CPQL**, **tasa de cierre madura**, **CAC**, **ROAS atribuido**, contribución neta tras costos/reembolsos (`ET01`–`ET06`) y veredicto explícito (`verdict_and_next_steps`) de si el negocio ya puede escalar o no. | `metrics_evaluate_economics` |

---

## 💬 Ejemplos reales de lo que puedes pedirle (desde el minuto 1)

Una vez conectado a Claude, Cursor o Antigravity, pídelo en lenguaje cotidiano:

1. **Para revisar impuestos, TRIBU-CR / SAT / leyes reales antes de abrir un negocio:**
   > *"Quiero montar una clínica dental / ecommerce en Costa Rica: entra a los portales oficiales (TRIBU-CR de Hacienda, SCIJ, CCSS) y dime qué trámites de facturación electrónica, IVA/renta y permisos del nicho debo revisar, más los pasos Semana 1–4 y punto de equilibrio."*
2. **Para investigar noticias económicas y competencia de un país:**
   > *"Revísame qué publican los diarios económicos de México sobre consumo y fintech esta semana, y audita la web y presencia en Meta Ad Library de estos 2 competidores."*
3. **Para crear o limpiar una web sin aspecto de plantilla IA (*Anti-AI-Slop*):**
   > *"Audita este HTML de mi landing con `brand_identity_audit` y `seo_geo_audit`: dime qué señales de AI slop tiene, si pasa WCAG 2.1, si `OAI-SearchBot` y Google la indexan bien y dame las variables CSS accesibles corregidas."*
4. **Para contratar personal calificado sin perder tiempo:**
   > *"Busca vacantes de Closer B2B remoto para calibrar habilidades en demanda, y luego evalúa y rankea estos 5 perfiles de LinkedIn con rúbrica 0–100, checklist de verificación, entrevista estructurada y prueba práctica."*
5. **Para rescatar ventas perdidas en tu embudo:**
   > *"Revisa mi CRM para este negocio: muéstrame qué leads llevan >24h esperando, en qué etapa se fuga más gente, qué mensajes de rescate enviar hoy y cuál es mi contribución neta real."*

---

## 🧭 Instalación fácil paso a paso (sin ser programador)

Puedes usarlo en **Windows, Mac o Linux**. Todo corre en tu computadora de forma privada y **no necesitas pagar ninguna API externa** para usar el núcleo (consultas de impuestos/leyes por país, planificador 0→1, catálogo de medios, ranking de talento, bolsas públicas sin llave, CRM SQLite, embudos, estrategia, branding/anti-slop, auditor SEO/GEO, innovación ODI/ERRC y cálculo económico).

### Paso 1 — Instala Node.js (solo se hace una vez)
1. Entra a 👉 **[nodejs.org](https://nodejs.org/)**
2. Descarga la versión **LTS** (*Recommended For Most Users*, **versión 22 o superior**).
3. Abre el instalador y completa los pasos por defecto.

### Paso 2 — Descarga CloseLoop en tu computadora
- **Opción A (Sin Git):** En esta página arriba, haz clic en el botón verde **`<> Code`** → **`Download ZIP`**, y descomprímelo.
- **Opción B (Con Git):** Abre Terminal o PowerShell y ejecuta:
  ```bash
  git clone https://github.com/santinofuentesAI/closeloop.git
  ```

### Paso 3 — Instala y verifica que todo funciona
Entra a la carpeta del proyecto en Terminal / PowerShell y ejecuta:

```bash
npm install
npm run build
npm test
```

Si al final ves **`pass 56`** y **`fail 0`**, **¡listo! CloseLoop está instalado y verificado al 100% en tu equipo.**

### Paso 4 (Opcional) — Agrega tus llaves solo si conectas APIs externas
Para usar conectores externos opcionales, copia `.env.example`:

```bash
cp .env.example .env
```
*(En Windows PowerShell: `copy .env.example .env`)*

Edita `.env` y llena **únicamente** lo que vayas a utilizar:
- **`APIFY_TOKEN`**: perfiles y anuncios públicos en Instagram, TikTok, Facebook, Meta Ad Library y conectores de empleo como LinkedIn/Indeed.
- **`META_SYSTEM_USER_TOKEN`**: lectura de métricas en Meta Ads (`P2` solo lectura).
- **`ELEVENLABS_API_KEY`**: generación de voces y efectos de sonido propios.
- **`HUBSPOT_ACCESS_TOKEN`**: sincronización opcional con HubSpot CRM.

> 🔒 **Privacidad garantizada:** tus credenciales (`.env`) y tu base SQLite (`private/`) están excluidas en `.gitignore` y **nunca salen de tu máquina**.

---

## 🤖 Conectar CloseLoop a tu Asistente de IA (Claude / Cursor / Antigravity)

Con `npm run build` compilado, registra el servidor MCP local en tu cliente (reemplazando `/RUTA/COMPLETA/A/closeloop` por la ruta real de tu carpeta):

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
| **P0 — Conocimiento** | Corpus público auditado (Hormozi, Meta 2026, YouTube/TikTok/CRO, 18+ papers de psicología, 8 países, Reddit, SEO/AEO/GEO/GBP, Viralidad & KDD 2024, Branding/Logos, Closing/Retención, ODI/ERRC, Talento, Impuestos/Leyes & Negocio 0-a-1) | **Completado en corpus público** (111 afirmaciones `MC-01`–`MC-111`, 37 conflictos `CF-01`–`CF-37`) | `docs/knowledge-review/` + `tests/knowledge/kt-baseline.test.ts` |
| **P1 — Contratos y SQLite** | 32 esquemas `O01`–`O32` (`zod`), almacenamiento `node:sqlite`, aislamiento por negocio, historial inmutable, onboarding y lanzamiento 0-a-1 | **Implementado y verificado** | `src/contracts/`, `src/workflows/store.ts`, `src/business/` |
| **P2 — Meta Lectura y Políticas** | Compuerta `O05`/`O06`, Meta Graph `v26.0` solo-lectura (`/insights`, `/me/adaccounts`) + guía MCP oficial | **Código base + pruebas mockeadas listos** *(pendiente token real)* | `src/policies/check.ts`, `src/connectors/meta/read.ts`, `docs/connections/` |
| **P3 — Investigación Social** | Conectores Apify (`IG`, `TT`, `FB`, `Meta Ad Library`) + oEmbed (`YT`/`TT`) con sanitización `G12` | **Código base + pruebas mockeadas listos** *(pendiente `APIFY_TOKEN`)* | `src/connectors/apify/research.ts`, `src/connectors/social/public-oembed.ts` |
| **P4 — Producción Audio/Video** | ElevenLabs TTS/SFX (bloqueando `eleven_text_to_sound_v2`) + HyperFrames `9:16` con zonas seguras, contraste WCAG y política anti-watermark | **Base implementada y probada** *(pendiente `ELEVENLABS_API_KEY` y render MP4 live)* | `src/connectors/elevenlabs/audio.ts`, `src/media/hyperframes-spec.ts` |
| **P5 — CRM, Embudos, Talento, Impuestos/Leyes País, Anti-Slop y Economía** | CRM nativo SQLite, HubSpot v3 opcional, motor `ET01`–`ET06`, auditores SEO/GEO, Branding/Logos & **Anti-AI-Slop Web**, Closing SPIN, Embudos, ODI/ERRC, Búsqueda de Talento/LinkedIn, Portales Tributarios/Leyes (TRIBU-CR, SAT, ARCA, etc.), Noticias País RSS y servidor MCP `closeloop-mcp` | **Implementado y verificado** *(56/56 tests en 15 suites)* | `src/crm/`, `src/metrics/`, `src/seo/`, `src/branding/`, `src/sales/`, `src/strategy/`, `src/talent/`, `src/market/`, `src/connectors/mcp/` |
| **P6–P8 — Escritura Meta y Piloto** | Escrituras acotadas en `PAUSED`, CAPI live (`ctwa_clid`/`lead_id`), piloto comercial real | **Planificado** | [plan-maestro-v1.md](./docs/plans/plan-maestro-v1.md) |

</details>

<details>
<summary><strong>2. Las 20 Herramientas MCP de <code>closeloop-mcp</code></strong></summary>

| Herramienta MCP | Qué hace y mejoras clave incluidas |
|---|---|
| `market_country_tax_and_laws` | Consulta portales tributarios y leyes vigentes por país (**TRIBU-CR / OVi Hacienda / SCIJ / CCSS en CR**, SAT/DOF MX, ARCA AR, DGI e-Tax PA, DIAN CO, SII CL, AEAT ES, IRS US), pasos iniciales, chequeos por nicho e inspección en vivo SSRF-safe + `G12` (devuelve `auth_required` si exige sesión). |
| `business_onboard` | Da de alta negocio, marca, presencia digital y oferta preservando faltantes (`G04`); devuelve contexto país (`countryMarketHint`) y ruta recomendada (`recommendedNextMcpTools`). |
| `business_zero_to_one_plan` | Planifica negocios 0→1 por país: punto de equilibrio, **matriz de sensibilidad** (`-15%` precio, `+20%` costo, meta mensual de ganancia), precios *Good-Better-Best*, hoja tributaria/legal país y plan Semana 1–4. |
| `market_country_news_intel` | Catálogo curado de medios económicos y reguladores (`CR`, `MX`, `AR`, `PA`, `CO`, `CL`, `ES`, `US`), Google News RSS (`G12`), **extracción de temas clave** (`signal_themes`) y búsquedas sugeridas. |
| `talent_search_jobs_and_profiles` | Busca vacantes/perfiles en Remotive, Arbeitnow, Greenhouse, Lever y LinkedIn/Indeed vía `APIFY_TOKEN` (`auth_required` si falta); **deduplica vacantes**, filtra `exclude_keywords` y resume **skills/salarios explícitos** (`hiring_market_insights`). |
| `talent_rank_candidates` | Rankea candidatos `0–100` sin inventar experiencia (`null`), genera entrevista estructurada + *work sample* y entrega **checklist de verificación + comparativa Tier A (`#1 vs #2`)**. |
| `crm_get_summary` | Resumen seguro aislado por `business_id` sin PII cruda; incluye **conteo sin responder, desglose por fuente y próximos pasos recomendados**. |
| `crm_intake_lead` | Registra leads de forma idempotente (`AT08`) con atribución auto-reportada y calcula **`sla_deadline_note`** según el SLA real del negocio (`<= 5 min`). |
| `crm_transition_lead` | Actualiza estado con evidencia e idempotencia, acepta **`qualification_notes`** y advierte al pasar a `'won'` si falta `crm_record_sale` (`AT18`). |
| `crm_record_sale` | Registra venta verificada (`O26`) rechazando inferencias de chat (`AT18`) y devuelve al instante **`sale_unit_economics`** (neto tras reembolsos y contribución unitaria real). |
| `social_research_public` | Consulta perfiles/anuncios (Apify) o metadatos YouTube/TikTok (oEmbed) con **`content_pattern_diagnostics`** (detección de hooks/curiosidad + cerco `G12`/`KT01`). |
| `meta_read_insights` | Lee insights de Meta Ads en modo **solo lectura** (`P2`) y calcula **`diagnostics_summary`** (`spend`, `clicks`, `CTR/CPC` combinados + recordatorio `G11`). |
| `metrics_evaluate_economics` | Calcula CPQL, CAC, ROAS atribuido, contribución y retorno (`ET01`–`ET06`) con **`verdict_and_next_steps`** (salud económica y permisos de decisión por madurez). |
| `seo_geo_audit` | Audita SEO técnico, AEO, GEO (`OAI-SearchBot`/Bing/Perplexity/AIO) y GBP; genera **`priority_action_plan`** ordenado por severidad con snippets listos de `robots.txt`/JSON-LD/UTM. |
| `brand_identity_audit` | Audita contraste WCAG 2.1, SVG/monocromo/32px, DBAs, 8 nichos (`Lote 07`) y **detector Anti-AI-Slop Web (`slop_audit` sobre HTML o URL)**; entrega **tokens CSS accesibles listos para copiar** y checklist de avatar/monocromo. |
| `sales_diagnose_closing` | Mide Speed-to-Lead (`p50`/`p90`), tasas por etapa y cotizaciones estancadas; incluye **plantillas de rescate sin presión** para leads recibidos/cotizados. |
| `growth_build_strategy` | Calcula CAC máximo de equilibrio, *Good-Better-Best*, closing SPIN, entregabilidad email y **plan de prioridades a 90 días** (`execution_priorities_90_days`). |
| `funnel_design_client` | Diseña embudo de 5 etapas por arquetipo y entrega **`copy_and_tracking_spec`** (plantilla UTM, convención `source_ids` y SLA objetivo). |
| `funnel_audit_and_board` | Audita fugas por etapa, tablero Kanban sin PII, atribución por fuente y destaca el **`highest_leverage_fix`** antes de subir gasto TOF. |
| `niche_value_innovation` | Puntúa ODI + Matriz ERRC (*Blue Ocean*), crea borrador `O15` acotado y redacta **borrador de posicionamiento + preguntas de entrevista de validación**. |

</details>

<details>
<summary><strong>3. Las 13 Skills Internas para Agentes (<code>skills/</code>)</strong></summary>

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
| [talent-market-and-launch](./skills/talent-market-and-launch/SKILL.md) | Selección de talento (`Schmidt & Hunter` / LinkedIn + APIs públicas), impuestos/leyes (TRIBU-CR, SAT, ARCA, etc.), noticias país y lanzamiento `0 -> 1`. |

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
  README.md                         # Guía principal
  package.json / tsconfig.json      # TypeScript ESM + test runner node:test
  .env.example / .gitignore         # Variables y exclusión estricta de private/, .env, *.sqlite
  docs/                             # Planes maestros, arquitectura MCP y lotes P0-01..P0-10
  skills/                           # 13 skills versionadas para agentes
  src/
    contracts/                      # Contratos O01..O32 y primitivos comunes
    business/                       # Onboarding adaptable + planificador 0-a-1 (zero-to-one.ts)
    workflows/                      # Store SQLite recuperable + aislamiento (store.ts)
    policies/                       # Compuerta O05/O06/presupuesto (check.ts)
    crm/                            # CRM nativo amigable para IA (agent-crm.ts)
    connectors/                     # Apify, Meta Read, oEmbed, HubSpot, ElevenLabs, MCP local
    media/                          # Constructor HyperFrames con zona segura 9:16 y WCAG
    metrics/                        # Motor económico ET01..ET06
    seo/                            # Auditor técnico SEO/AEO/GEO/GBP (audit.ts)
    branding/                       # Auditor de branding, logos SVG, WCAG 2.1, Anti-AI-Slop y nichos
    sales/                          # Diagnóstico de closing, estrategia y embudos de clientes
    strategy/                       # Innovación en nichos ODI + Blue Ocean ERRC
    talent/                         # Búsqueda en bolsas/LinkedIn + ranking estructurado (recruiting.ts)
    market/                         # Noticias económicas, impuestos (TRIBU-CR/SAT/etc.) y leyes por país
    utils/                          # Helpers compartidos (seguridad URL/SSRF)
  tests/                            # 15 suites TDD (56 pruebas automatizadas)
```

</details>

---

### Comandos rápidos de verificación

```bash
npm run typecheck   # Verifica tipos estrictos TypeScript
npm test            # Compila y ejecuta las 56 pruebas automatizadas
npm run mcp:start   # Inicia el servidor MCP local por stdio
```
