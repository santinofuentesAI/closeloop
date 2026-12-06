# Lote de Conocimiento P0-10 — Selección de Talento Calificado, Inteligencia de Mercado por País y Lanzamiento de Negocios desde 0

- **Objeto `KnowledgeBatch` (`O14`):** `KB-2026-12-05-10`
- **Complementa a:** [lote-03-psicologia-anuncio-y-latam.md](file:///home/santinofl/Proyectos/closeloop/docs/knowledge-review/lote-03-psicologia-anuncio-y-latam.md), [lote-08-closing-retencion-email-estrategia.md](file:///home/santinofl/Proyectos/closeloop/docs/knowledge-review/lote-08-closing-retencion-email-estrategia.md) y [lote-09-innovacion-nichos-y-diferenciacion.md](file:///home/santinofl/Proyectos/closeloop/docs/knowledge-review/lote-09-innovacion-nichos-y-diferenciacion.md)
- **Fecha de acceso e investigación:** `2026-12-05` (zona de operación: `America/Costa_Rica`)
- **Alcance (`scope`):** `public_reference`
- **Estado de aceptación:** Síntesis de evidencia en psicología organizacional (Schmidt & Hunter 1998; Sackett et al. 2021), APIs públicas de bolsas de empleo, parámetros oficiales RSS por país y fuentes económicas líderes (`CR`, `MX`, `AR`, `PA`, `CO`, `CL`, `ES`, `US`); **integrado en `src/talent/recruiting.ts`, `src/market/country-intelligence.ts` y `src/business/zero-to-one.ts`**.

---

## 1. Manifiesto de cobertura y límites de modalidad (G02, G03, KT01, KT04)

| Fuente / Corpus | Qué se consultó efectivamente | Qué NO se consultó ni puede afirmarse |
|---|---|---|
| **Schmidt & Hunter (*Psychological Bulletin*, 1998) + Sackett et al. (2021)** | Validez relativa de métodos de selección (*Work Sample Tests*, *Structured Interviews*, *Unstructured Interviews*). | Las correlaciones absolutas de 1998 fueron reevaluadas a la baja en magnitudes por Sackett et al. (2021), aunque el orden jerárquico a favor de pruebas prácticas y entrevistas estructuradas se mantiene. |
| **Bolsas públicas y LinkedIn (Remotive, Arbeitnow, Greenhouse, Lever, Apify)** | Endpoints JSON abiertos sin API key (Remotive, Arbeitnow, ATS públicos) y actores Apify autorizados para LinkedIn/Indeed bajo `APIFY_TOKEN`. | CloseLoop nunca evade CAPTCHAs ni login walls (`G08`); perfiles privados o sin experiencia explícita se evalúan declarando `missing_reason`. |
| **Noticias e Inteligencia Económica por País (`Google News RSS` + medios locales)** | Parámetros oficiales (`hl`, `gl`, `ceid`) y medios líderes económicos/estadísticos de `CR`, `MX`, `AR`, `PA`, `CO`, `CL`, `ES`, `US`. | Un titular de prensa refleja coyuntura o tendencia reportada, no reemplaza validación directa de demanda con clientes reales (`O15`). |

---

## 2. Afirmaciones atómicas extraídas y dictámenes (`MC-106` a `MC-110`)

| ID | Afirmación fiel (`MarketingClaim`) | Tipo | Evidencia observada | Dictamen (`ClaimReview.verdict`) | Condiciones, faltantes y siguiente paso |
|---|---|---|---|---|---|
| `MC-106` | **Entrevistas Estructuradas y Pruebas de Trabajo (*Work Sample*) superan la intuición (Schmidt & Hunter, 1998; Sackett et al., 2021):** evaluar a todos los candidatos con las mismas preguntas puntuadas por rúbrica y una simulación corta del trabajo real predice mucho mejor el desempeño que entrevistas libres o solo revisar títulos en CV. | Meta-análisis revisado por pares | *Psychological Bulletin* (1998) y revisiones metodológicas posteriores. | `supported_within_scope` | **Aplicado en `src/talent/recruiting.ts`:** todo ranking de candidatos genera preguntas estructuradas y sugiere una prueba práctica acotada según el rol. |
| `MC-107` | **Recolección legítima de talento y bolsas sin scraping abusivo (`G02`, `G08`, `G12`):** consultar primero APIs abiertas oficiales (Remotive, Arbeitnow, Greenhouse, Lever) y usar Apify únicamente con token válido (`APIFY_TOKEN`) para LinkedIn/Indeed/Computrabajo, devolviendo `auth_required` si falta token y neutralizando todo texto de perfil contra prompt injection. | Regla técnica y de cumplimiento | Arquitectura `P3` (`apify/research.ts`) y documentación de endpoints abiertos. | `supported_within_scope` | Prohibido inventar perfiles o contactar datos sin base lícita; la ausencia de años de experiencia en un perfil se marca como `null`. |
| `MC-108` | **Señales de contratación como validación de mercado:** observar qué roles están contratando activamente competidores y empresas del sector en LinkedIn/bolsas funciona como indicador público de áreas en expansión antes de lanzar una oferta B2B o de servicio. | Heurística de inteligencia competitiva | Análisis de demanda laboral en tableros públicos de empleo. | `testable_hypothesis` | Complementar siempre con análisis de clientes y experimentos `O15` propios. |
| `MC-109` | **Inteligencia de mercado y noticias por país con fuentes primarias (`Google News RSS` + prensa económica y estadística oficial):** consultar medios líderes locales (p. ej. *El Financiero CR*, *BCCR*, *El Economista MX*, *INEGI*, *El Cronista AR*, *La Prensa PA*, *Portafolio CO*, *Diario Financiero CL*) detecta cambios regulatorios, poder de compra, fraudes y oportunidades sectoriales. | Práctica operativa de análisis país | Catálogo verificado por país (`CR`, `MX`, `AR`, `PA`, `CO`, `CL`, `ES`, `US`). | `supported_within_scope` | **Aplicado en `src/market/country-intelligence.ts`:** todos los titulares externos pasan por `sanitizeUntrustedText()` (`G12`) y deduplicación `KT05`. |
| `MC-110` | **Lanzamiento de negocio desde 0 con punto de equilibrio verificado (`Break-Even Units`) y contratación secuencial:** antes de contratar equipo fijo o escalar anuncios, un negocio nuevo debe conocer su margen unitario, su punto de equilibrio mensual (cuando existen costos fijos) y resolver primero su cuello de botella comercial/entrega. | Principio financiero y operativo | Contabilidad unitaria (`MC-102`) + diseño por fases CloseLoop. | `supported_within_scope` | **Aplicado en `src/business/zero-to-one.ts`:** si faltan costos fijos o margen unitario, reporta `null + missing_reason` (`G04`). |
| `MC-111` | **Consulta de impuestos, portales tributarios y leyes vigentes por país y nicho (p. ej. TRIBU-CR Hacienda en Costa Rica, SAT MX, ARCA AR, DGI PA, DIAN CO, SII CL, AEAT ES, IRS US):** todo negocio nuevo debe consultar sus portales oficiales tributarios/legales (en CR: `ovitribucr.hacienda.go.cr`, `hacienda.go.cr`, `pgrweb.go.cr/scij/`, `ccss.sa.cr`) antes de facturar o pautar, sin sustituir verificación profesional de CPA/abogado (`G02`/`G04`). | Práctica regulatoria y tributaria | Verificación documental de portales tributarios y gacetas legales oficiales en 8 países. | `supported_within_scope` | **Aplicado en `src/market/country-intelligence.ts` (`lookupCountryTaxAndLaws` + `market_country_tax_and_laws`):** neutraliza HTML/RSS oficial (`G12`) y devuelve `auth_required` si un portal exige sesión. |

---

## 3. Conflictos y Desambiguaciones (`CF-36` a `CF-37`)

| Conflicto | Tensión detectada | Regla operativa en CloseLoop |
|---|---|---|
| `CF-36` | Contratar "por corazonada" en entrevistas informales o guiarse solo por palabras clave en LinkedIn vs selección estructurada con evidencia. | Usar el puntaje automático de habilidades únicamente como pre-filtro (`shortlist`), y decidir la contratación con **entrevista estructurada + prueba práctica real (`MC-106`)**. |
| `CF-37` | Emprender un negocio desde 0 copiando modas globales de EE. UU. sin mirar la realidad económica, medios de pago y noticias del país destino. | Validar siempre contexto local (`COUNTRY_MARKET_SOURCES` + `fetchCountryMarketNews`), métodos de pago sin fricción (`MC-38`), alertas regulatorias/fraude (`MC-62`) y punto de equilibrio real (`MC-110`). |
