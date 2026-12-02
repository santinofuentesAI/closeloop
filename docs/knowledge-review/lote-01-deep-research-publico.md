# Lote de Conocimiento P0-01 — Deep Research Público (Hormozi, Meta Ads, Creatividad, Leads y Medición)

- **Objeto `KnowledgeBatch` (`O14`):** `KB-2026-12-01-01`
- **Fecha de acceso e investigación:** `2026-12-01` (zona de operación: `America/Costa_Rica`)
- **Alcance (`scope`):** `public_reference` (sin datos privados de clientes; aplicable como insumo para revisión antes de `P1`/`P3`)
- **Estado de aceptación del lote:** Revisión documental completada sobre resúmenes web indexados; **pendiente revisión de fidelidad y prioridades del usuario** y **pendiente ejecución de pruebas funcionales/comerciales**.

---

## 1. Manifiesto de cobertura y límites de modalidad (G02, G03, KT01, KT04)

| Fuente / Grupo | Qué se consultó efectivamente | Qué NO se consultó ni puede afirmarse |
|---|---|---|
| **Alex Hormozi** (`$100M Offers`, `$100M Leads`, *Paid Ads Playbook Pt I & II* en YouTube / Acquisition.com) | Resúmenes web indexados, guías estructuradas de los libros y fichas de videos en YouTube. | No se reprodujeron los videos cuadro a cuadro ni se descargaron transcripciones completas línea por línea; no hay evidencia auditada de cortes, edición visual o métricas privadas de sus cuentas. |
| **Meta Engineering & Docs** (`engineering.fb.com`, `developers.facebook.com`, guías de Andromeda, GEM, Advantage+ Leads, CAPI CRM, CAPI Business Messaging) | Publicaciones de ingeniería sobre Andromeda/GEM, documentación de `lead_id`, `ctwa_clid`, deduplicación y guías de configuración vigentes 2025–2026. | La documentación técnica describe capacidades e interfaces del proveedor; **no acredita permisos ni funcionamiento en una cuenta específica del usuario** (G06) ni eficacia comercial por sí sola. |
| **Benchmarks creativos** (Motion Creative Benchmarks, análisis de Hook/Hold Rate vs CPA/ROAS) | Resúmenes de reportes agregados de industria y guías de diagnóstico. | No se inspeccionó el dataset crudo de Motion ni su segmentación exacta por país/sector (especialmente LatAm/Costa Rica); los porcentajes son promedios externos, no garantías locales. |
| **Estudios empíricos** (MIT/InsideSales 2007, HBR 2011, Gordon et al. *Marketing Science* 2019) | Resúmenes académicos y análisis metodológicos publicados. | Los tamaños muestrales corresponden a EE. UU. (2007–2019); no se descargó el PDF completo de Gordon et al. en esta sesión, aunque coincide con la referencia `R24` del plan maestro. |
| **Click-to-WhatsApp en LatAm / Costa Rica** | Guías de proveedores y agencias sobre CTWA, tasas estimadas y ventana de 72h. | Las tasas reportadas (p. ej. 10–25% chat-a-lead/venta) provienen de blogs de proveedores sin auditoría independiente ni desglose por ticket o sector en Costa Rica. |

---

## 2. Afirmaciones atómicas extraídas y dictámenes (`O09`, `O10`, `O11`)

Categorías de dictamen según sección 5.7 del plan maestro:
- `supported_within_scope`: respaldo consultado suficiente dentro de sus condiciones explícitas.
- `needs_context`: faltan condiciones o contexto local para interpretarla o aplicarla.
- `testable_hypothesis`: propuesta plausible que requiere prueba en negocio/cuenta concreta.
- `contradicted_within_scope`: evidencia pertinente la contradice dentro de ese alcance.
- `unverifiable`: evidencia insuficiente o inaccesible.

### Bloque A — Oferta y Captación (Alex Hormozi: `$100M Offers` y `$100M Leads`)

| ID | Afirmación fiel (`MarketingClaim`) | Tipo | Evidencia observada | Dictamen (`ClaimReview.verdict`) | Condiciones, faltantes y siguiente paso |
|---|---|---|---|---|---|
| `MC-01` | **Core Four:** toda captación se organiza en 4 canales según audiencia (tibia/fría) y escala (1-a-1 / 1-a-muchos): *Warm Outreach*, *Cold Outreach*, *Posting Content* y *Paid Ads*. | Marco conceptual / recomendación | Libro `$100M Leads` y resúmenes de Acquisition.com / YouTube. | `supported_within_scope` | Útil como taxonomía de canales en `O01`/`O15`. No indica cuál canal produce menor CAC en un negocio específico de Costa Rica; requiere comparación local en `P3`/`P7`. |
| `MC-02` | **Ecuación de Valor:** el valor percibido sube al aumentar *Dream Outcome* y *Perceived Likelihood*, y bajar *Time Delay* y *Effort & Sacrifice*; en lugar de descontar precio, conviene apilar bonos y revertir riesgo con garantías. | Marco conceptual / recomendación | `$100M Offers` (resúmenes y guías de diseño de oferta). | `testable_hypothesis` | Aplicable al diseñar `O03` (`Offer`) y `O18` (`CreativeBrief`). Faltante: impacto real en margen neto, devoluciones y costo operativo de cumplir garantías agresivas en cada sector. |
| `MC-03` | **Salty Pretzel / Lead Magnet:** antes de vender la oferta principal a tráfico frío en anuncios pagados, un lead magnet de alto valor que resuelva un problema acotado genera demanda hacia la oferta central. | Estrategia / causalidad declarada | `$100M Leads` (resúmenes de módulo Paid Ads). | `testable_hypothesis` | Plausible para ofertas complejas/high-ticket. En servicios locales inmediatos (p. ej. urgencias o compras directas en Costa Rica), un lead magnet intermedio puede añadir fricción innecesaria frente a oferta directa por WhatsApp. Probar en `P3`. |
| `MC-04` | **Estructura de anuncio Callout → Value → CTA y Hook-Retain-Reward:** los primeros 1–3 segundos deben filtrar al avatar correcto, retener con pasos/listas/historias y cerrar con instrucción explícita + urgencia/escasez. | Recomendación creativa | `$100M Leads` y resúmenes de YouTube (*Paid Ads Playbook*). | `testable_hypothesis` | Sirve como plantilla de guion en `O18`/`O20`. Falta evidencia comparativa contra anuncios estáticos directos o demostraciones de producto en el sector piloto. |
| `MC-05` | **Volumen masivo de hooks (20–50 variaciones por cuerpo) y mentalidad "Lose Money → Scale Winners":** el dinero en paid ads está en iterar volumen de hooks y presupuestar pérdidas iniciales de aprendizaje. | Recomendación operativa | Resúmenes comunitarios y análisis de YouTube de Hormozi. | `needs_context` | **Conflicto C01:** con presupuestos pequeños (PYMEs), lanzar 20–50 variantes simultáneas fragmenta el gasto y atrapa los conjuntos en *Learning Limited*. Además, "perder dinero" exige techo explícito de pérdida de aprendizaje (sección 6.1). |

### Bloque B — Arquitectura Meta Ads 2025–2026 (Andromeda, GEM, Advantage+ y Formatos)

| ID | Afirmación fiel (`MarketingClaim`) | Tipo | Evidencia observada | Dictamen (`ClaimReview.verdict`) | Condiciones, faltantes y siguiente paso |
|---|---|---|---|---|---|
| `MC-06` | **Andromeda y GEM:** Andromeda es el motor de recuperación (*retrieval*) de primera etapa de Meta (escala >1B anuncios/seg con co-diseño GPU/MTIA), y GEM es el modelo fundacional *RecSys* que transfiere inteligencia semántica al ranking. | Hecho técnico | Publicaciones oficiales de Engineering at Meta (`engineering.fb.com`, late 2024–oct 2026). | `supported_within_scope` | Explica por qué Meta procesa señales semánticas del creativo sin micro-segmentación manual. No prescribe un número mágico fijo de anuncios por campaña. |
| `MC-07` | **Diversificación creativa real vs cambios cosméticos:** bajo Andromeda, variaciones menores (mismo guion con leve cambio de texto o color de fondo) se agrupan como el mismo concepto y no abren nuevos bolsillos de audiencia; la diversidad real exige distintos ángulos, personas, formatos y estilos visuales. | Hecho técnico / recomendación | Análisis de ecosistema Meta + guías Advantage+ (2025–2026). | `supported_within_scope` (mecanismo) / `testable_hypothesis` (efecto en cuenta piloto) | Aplica directamente al diseño de variantes en `O15` (`Experiment`) y `O18`: probar conceptos distintos antes de micro-iterar colores/copys. |
| `MC-08` | **Retiro de Dynamic Creative (DCA) en ad-set y del botón independiente "Flexible Format":** Meta retiró esos flujos heredados y los consolidó en **Advantage+ creative** con control **Flexible media**, restaurando mapeo de texto/URL por activo y desglose por media. | Hecho técnico | Documentación y reportes de cambios de Ads Manager 2025–2026 (verificado en fuentes técnicas). | `supported_within_scope` | **Activa KT10:** suspender recomendaciones basadas en `3:2:2` dentro de Dynamic Creative clásico como flujo único obligatorio; verificar UI/API vigente en `P2`. |
| `MC-09` | **Fase de aprendizaje (~50 eventos/semana por conjunto):** conjuntos por debajo de ~50 eventos de optimización semanales sufren entrega errática y mayor costo (reportado ~28% más caro en análisis basados en datos Meta). | Hecho técnico / observación | Guías de Meta Ads y análisis técnicos. | `supported_within_scope` (guía técnica) / `needs_context` (impacto real) | No tomar "Learning Limited" como bloqueo absoluto: si el CPA/margen real es rentable en presupuestos locales pequeños, evaluar por economía (`O31`) y consolidar conjuntos en vez de fragmentar. |
| `MC-10` | **Advantage+ Audience toma las segmentaciones como sugerencias:** la IA de Meta puede salir fuera de los parámetros sugeridos (edad, intereses, semillas) si predice mayor conversión, manteniendo duros únicamente país/geo, idioma y edad mínima legal. | Hecho técnico | Documentación y guías de Advantage+ Leads / Sales 2025–2026. | `supported_within_scope` | Crítico en negocios locales (Costa Rica / zonas específicas): validar en `P2`/`P6` qué restricciones geográficas son duras y verificar calidad geográfica de leads entrantes. |

### Bloque C — Señales, Captación de Leads, CRM y WhatsApp (CTWA)

| ID | Afirmación fiel (`MarketingClaim`) | Tipo | Evidencia observada | Dictamen (`ClaimReview.verdict`) | Condiciones, faltantes y siguiente paso |
|---|---|---|---|---|---|
| `MC-11` | **Tradeoff de destino (Instant Forms vs Landing Page vs Click-to-WhatsApp):** los Instant Forms bajan el CPL por menor fricción pero suelen traer menor intención salvo con preguntas calificadoras; las Landing Pages suben fricción e intención; CTWA encaja con preferencia conversacional en LatAm pero exige respuesta inmediata. | Observación / regla condicionada | Comparativas de captación Meta y guías de embudos. | `supported_within_scope` | Regla candidata para `O12` (`OperatingRule`), condicionada a la capacidad de atención del negocio (`O01.capacity`) y ticket de la oferta (`O03`). |
| `MC-12` | **Conversion Leads + CAPI for CRM:** optimizar por calidad exige guardar el `lead_id` (15–17 dígitos), enviar datos normalizados con SHA-256, deduplicar con `event_id` + `event_name`, idealmente contar con **200+ leads/mes**, optimizar una etapa con tasa **1%–40%** que ocurra en **≤28 días**, enviar actualizaciones diarias y esperar **2–4 semanas** de recalibración. | Hecho técnico / requisito de plataforma | Documentación Meta para desarrolladores y guías de integración CAPI CRM. | `supported_within_scope` | **Vital para P5:** negocios piloto con <200 leads/mes o ciclos >28 días deben elegir un hito intermedio (`QualifiedLead` / cita) en lugar de `Closed/Won` para evitar falta de señal. |
| `MC-13` | **CAPI for Business Messaging (WhatsApp):** permite reportar `LeadSubmitted`, `QualifiedLead`, `InitiateCheckout` y `Purchase` vía `POST /v26.0/{DATASET_ID}/events` usando `action_source: "business_messaging"`, `messaging_channel: "whatsapp"` y el `ctwa_clid` capturado del webhook dentro de una ventana de **7 días**. | Hecho técnico | Documentación técnica Meta CAPI Business Messaging. | `supported_within_scope` | Define contrato exacto para el conector CRM/WhatsApp en `P5` (`O24`, `O25`, `O29`). Verificar versión vigente de Graph API en `P2`. |
| `MC-14` | **Benchmarks de CTWA en LatAm / Costa Rica:** 70%–80% de clics inician chat, 10%–25% de chats convierten a lead calificado/venta, restringir destino solo a WhatsApp (no multidestino) mejora intención, y Meta otorga ventana de atención de 72 horas desde el último mensaje entrante. | Mixto: hecho técnico (72h) + observación comercial declarada (tasas) | Blogs de proveedores SaaS de WhatsApp y agencias LatAm. | `supported_within_scope` (regla 72h) / `testable_hypothesis` (tasas 10–25% y exclusividad WhatsApp) | No presupuestar ROI asumiendo 25% de cierre en chat. Medir tasa real del piloto en `P5`/`P7` con precios en CRC/USD claros. |

### Bloque D — Creatividad Audiovisual, Fatiga y Métricas de Atención

| ID | Afirmación fiel (`MarketingClaim`) | Tipo | Evidencia observada | Dictamen (`ClaimReview.verdict`) | Condiciones, faltantes y siguiente paso |
|---|---|---|---|---|---|
| `MC-15` | **Tasas de acierto y fatiga creativa (Motion Benchmarks):** solo ~4%–8% de anuncios nuevos se vuelven ganadores escalables (~3.8–4% cuentas pequeñas, ~8–9% cuentas >$1M/mes); ~50% recibe gasto mínimo; probabilidad de conversión cae ~45% hacia la 4.ª exposición y la fatiga ocurre hoy en ~2–3 semanas. | Observación de dataset externo | Resúmenes de reportes *Motion Creative Benchmarks* (2025–2026). | `needs_context` | Útil para dimensionar expectativas de `O15` (no esperar 100% de acierto), pero proviene principalmente de cuentas ecommerce/DTC internacionales; validar cadencia de fatiga en cuentas locales pequeñas. |
| `MC-16` | **Hook Rate (≥30–35%) y Hold Rate (≥25–30%) vs Clickbait:** Hook Rate alto sin Hold Rate ni alineación de intención dispara clics baratos y empeora CPA/CVR (ejemplo reportado: gancho humorístico subió Hook Rate +11% pero bajó CVR -26%). | Observación / correlación parcial | Análisis de datasets creativos (Uplifted, AdManage, Taylor Sicard). | `supported_within_scope` | Refuerza directamente **G11**: usar Hook/Hold únicamente como métricas diagnósticas (`diagnostic_metric_ids` en `O15`), nunca como objetivo de puja ni sustituto de `CPQL`/`CAC`. |

### Bloque E — Velocidad de Respuesta (Speed-to-Lead) y Medición Causal

| ID | Afirmación fiel (`MarketingClaim`) | Tipo | Evidencia observada | Dictamen (`ClaimReview.verdict`) | Condiciones, faltantes y siguiente paso |
|---|---|---|---|---|---|
| `MC-17` | **Regla de los 5 minutos (MIT 2007 / HBR 2011):** responder en ≤5 min vs 30 min se asoció con 100x probabilidad de contacto y 21x de calificación (MIT, ~15k leads en 6 empresas); responder <1h dio ~7x calificación (HBR, 2,241 empresas EE. UU., promedio 42h). | Observación empírica histórica | Estudios Oldroyd / InsideSales (2007) y HBR (2011). | `supported_within_scope` (disponibilidad) / `needs_context` (cierre y canal) | **Límite clave:** ninguno midió ventas cerradas; midieron contacto/calificación telefónica en formularios web en EE. UU. En lead magnets informativos o WhatsApp asincrónico en CR, una llamada agresiva al segundo puede generar rechazo. Probar SLA óptimo en `P5`/`P7`. |
| `MC-18` | **Sesgo observacional frente a experimentos reales (Gordon et al., 2019):** en 15 experimentos aleatorizados en Facebook (500M observaciones, 1.6B impresiones), los métodos observacionales sobreestimaron sistemáticamente el efecto publicitario, errando por un factor de 3x o más en ~la mitad de los casos. | Evidencia empírica causal | *Marketing Science* (2019), referencia `R24` del plan maestro. | `supported_within_scope` | Fundamento metodológico para **G15** y sección 12.5: no presentar ROAS atribuido de plataforma como ROI causal incremental. |
| `MC-19` | **Requisitos prácticos de Meta Conversion Lift:** los estudios self-serve suelen requerir historial previo (~$5,000 USD y ~500 conversiones/año) y presupuesto de prueba recomendado de ~$5,000+ USD en ≥28 días con holdout del 10%–20%; debajo de eso, el test suele salir estadísticamente inconcluso. | Hecho técnico / límite estadístico | Documentación y guías técnicas de Meta Conversion Lift. | `supported_within_scope` | Crucial para PYMEs piloto: si no hay volumen/presupuesto para Lift, el sistema debe reportar resultados observados/asociados con límites explícitos (`O31`), nunca inventar significancia. |

---

## 3. Conflictos detectados y resoluciones propuestas (`O13 ConflictCase`)

| ID | Afirmaciones en tensión | Tipo de conflicto | Resolución metodológica (`O13.resolution`) |
|---|---|---|---|
| `CF-01` | `MC-05` (testear 20–50 hooks/variantes rápido) vs `MC-09` (50 eventos/semana/conjunto; fragmentación en presupuestos pequeños). | Escala presupuestaria | Con presupuesto PYME (<$100/día), priorizar **1–2 campañas consolidadas** con 3–6 conceptos macro realmente distintos (`MC-07`) por ciclo de 7 días en vez de lanzar 30 micro-variantes simultáneas que nunca salen de aprendizaje. |
| `CF-02` | Método `3:2:2` en Dynamic Creative clásico vs `MC-08` (retiro de DCA ad-set y Flexible Format toggle; consolidación en Advantage+ creative / Flexible media). | Vigencia técnica (`KT10`) | Suspender el patrón DCA clásico como arquitectura objetivo. Usar anuncios individuales consolidados por concepto o Advantage+ creative con mapeo explícito por activo, verificando la UI/API actual de la cuenta en `P2`. |
| `CF-03` | "Optimizar ganchos para lograr >35% Hook Rate" (`MC-04` mal aplicado) vs `MC-16` (ganchos de curiosidad/humor disparan Hook Rate pero hunden CVR -26%). | Métrica de atención vs negocio (`G11`) | Todo gancho debe filtrar por problema/avatar real (*Callout* de `MC-04`). Descartar variantes de alto Hook Rate si elevan el CPQL o reducen la tasa de calificación. |
| `CF-04` | "Llamar en <5 minutos siempre multiplica ventas 100x" vs límites de `MC-17` (solo mide contacto telefónico en formularios web, no cierres; preferencia conversacional por WhatsApp en Costa Rica). | Transferibilidad y definición | Medir SLA de **primera atención efectiva** por el canal esperado por el usuario (WhatsApp/chat o llamada según oferta) y contrastar su correlación real con citas/cierres en `P5`/`P7`. |
| `CF-05` | "Buscar el menor CPL posible" (Instant Forms o Conversaciones Iniciadas) vs `MC-12` / `MC-13` (optimización por *Conversion Leads* y eventos CRM con `lead_id` / `ctwa_clid`). | Calidad de señal | El CPL bruto solo es métrica diagnóstica. La métrica rectora es **Costo por Lead Calificado (CPQL)** y **Contribución después de adquisición** (`O16`), condicionando el cambio a *Conversion Leads* a tener ≥200 leads/mes o hitos con ≤28 días. |

---

## 4. Hipótesis de experimento priorizadas para el negocio piloto (`O15` en borrador, sin ejecución)

1. **H1 — Arquitectura de destino (WhatsApp dedicado vs Formulario con calificación):** En Costa Rica, ¿un flujo *Click-to-WhatsApp* con triaje estructurado de 3 preguntas y precio transparente en CRC/USD produce menor **Costo por Lead Calificado (CPQL)** que un *Instant Form* de "Mayor Intención" con 2 preguntas calificadoras, manteniendo igual oferta y creativos?
2. **H2 — Diversificación de ángulos (Concepto vs Estética):** Para el negocio piloto, ¿3 conceptos genuinamente distintos (p. ej. *Founder/Experto hablando del problema*, *Demo/Prueba visual*, *Estático comparativo con oferta*) superan en CPQL y estabilidad de gasto a 3 variantes estéticas del mismo guion?
3. **H3 — Regla de Oferta (Grand Slam / Garantía condicional vs Oferta estándar):** Siguiendo `MC-02`, ¿agregar un bono de implementación rápida o garantía condicional explícita (validada con márgenes reales en `O03`) aumenta la tasa de cierre sin deteriorar la contribución después de adquisición?

---

## 5. Fuentes consultadas (acceso `2026-12-01`)

- Engineering at Meta — Andromeda (retrieval engine) & GEM (Generative Ads Recommendation Model): `engineering.fb.com` (búsqueda indexada `2026-12-01`).
- Meta Developers / CAPI — Conversion Leads CRM (`lead_id`, SHA-256, deduplicación `event_id`/`event_name`) y CAPI for Business Messaging (`ctwa_clid`, `/v26.0/{DATASET_ID}/events`, ventana 7 días).
- Alex Hormozi — `$100M Offers` (Value Equation, Grand Slam Offer, garantías, bonos, escasez/urgencia) y `$100M Leads` (Core Four, Lead Magnets, Paid Ads Playbook Pt I & II en Acquisition.com / YouTube).
- Motion Creative Benchmarks & análisis de Hook/Hold Rate vs CVR/CPA (resúmenes públicos 2025–2026).
- Estudios MIT/InsideSales (Oldroyd, 2007) y Harvard Business Review (*The Short Life of Online Sales Leads*, 2011) + análisis metodológicos de limitaciones.
- Gordon, Zettelmeyer, Bhargava & Chapsky (2019), *"A Comparison of Approaches to Advertising Measurement: Evidence from Big Field Experiments at Facebook"*, *Marketing Science* (`R24`).
- Guías de evolución de formatos Meta 2025–2026 (retiro de Dynamic Creative ad-set y Flexible Format toggle hacia Advantage+ creative / Flexible media) y requisitos de Meta Conversion Lift.
