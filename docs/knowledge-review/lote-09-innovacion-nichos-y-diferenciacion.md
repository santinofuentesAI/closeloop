# Lote de Conocimiento P0-09 — Búsqueda de Oportunidades, Innovación en Nichos (JTBD / ODI) y Diferenciación (*Blue Ocean* ERRC)

- **Objeto `KnowledgeBatch` (`O14`):** `KB-2026-12-02-09`
- **Complementa a:** [lote-01-deep-research-publico.md](file:///home/santinofl/Proyectos/closeloop/docs/knowledge-review/lote-01-deep-research-publico.md), [lote-04-papers-psicologia-y-reddit.md](file:///home/santinofl/Proyectos/closeloop/docs/knowledge-review/lote-04-papers-psicologia-y-reddit.md), [lote-07-branding-logos-identidad-visual.md](file:///home/santinofl/Proyectos/closeloop/docs/knowledge-review/lote-07-branding-logos-identidad-visual.md) y [lote-08-closing-retencion-email-estrategia.md](file:///home/santinofl/Proyectos/closeloop/docs/knowledge-review/lote-08-closing-retencion-email-estrategia.md)
- **Fecha de acceso e investigación:** `2026-12-02` (zona de operación: `America/Costa_Rica`)
- **Alcance (`scope`):** `public_reference`
- **Estado de aceptación:** Síntesis de marcos estratégicos consolidados en innovación y estrategia competitiva (Christensen JTBD; Ulwick *Outcome-Driven Innovation*; Kim & Mauborgne *Blue Ocean Strategy / ERRC*); **integrado en `src/strategy/niche-innovation.ts` y `skills/offer-and-psychology/SKILL.md`**.

---

## 1. Manifiesto de cobertura y límites de modalidad (G02, G03, KT01, KT04)

| Fuente / Marco | Qué se consultó efectivamente | Qué NO se consultó ni puede afirmarse |
|---|---|---|
| **Clayton Christensen & Anthony Ulwick (*Jobs-to-be-Done* / *Outcome-Driven Innovation*)** | Definición funcional del *Job* del cliente, descomposición en resultados deseados (*desired outcomes*) y fórmula matemática del **Opportunity Score** ($\text{Importance} + \max(\text{Importance} - \text{Satisfaction}, 0)$) para detectar resultados desatendidos vs sobre-servidos. | Los puntajes de importancia y satisfacción son hipótesis hasta no validarse con entrevistas, reseñas, notas de pérdida del CRM o encuestas reales del nicho (`G03`, `G04`). |
| **W. Chan Kim & Renée Mauborgne (*Blue Ocean Strategy*, *HBR* — Matriz ERRC)** | Principio de *Value Innovation* (romper la disyuntiva diferenciación vs costo bajo) mediante la matriz de 4 acciones: **Eliminar**, **Reducir**, **Elevar**, **Crear**. | Una diferenciación teórica en papel no garantiza demanda rentable hasta probarse contra el mercado (`O15` + `ET01`–`ET06`). |

---

## 2. Afirmaciones atómicas extraídas y dictámenes (`MC-103` a `MC-105`)

| ID | Afirmación fiel (`MarketingClaim`) | Tipo | Evidencia observada | Dictamen (`ClaimReview.verdict`) | Condiciones, faltantes y siguiente paso |
|---|---|---|---|---|---|
| `MC-103` | **Outcome-Driven Innovation y *Jobs-to-be-Done* (Christensen / Ulwick):** los clientes no compran categorías de producto, sino progreso en un *Job* concreto; medir **Importancia** vs **Satisfacción actual** con $\text{Opportunity} = I + \max(I - S, 0)$ revela resultados **desatendidos (*underserved*)** donde innovar y resultados **sobre-servidos (*overserved*)** donde recortar costo sin perder valor. | Marco analítico + fórmula cuantitativa | Literatura *JTBD* / *ODI* (Christensen, Ulwick / Strategyn). | `supported_within_scope` | **Aplicado en `src/strategy/niche-innovation.ts`:** exige declarar el origen de evidencia (`customer_interviews`, `reviews_and_reddit`, `crm_loss_notes` vs `internal_hypothesis`). |
| `MC-104` | **Value Innovation y Matriz ERRC (Kim & Mauborgne — *Blue Ocean Strategy*):** para dejar de competir solo bajando precio en un mercado saturado (*Red Ocean*), el negocio debe **Eliminar** lo que la industria da por sentado sin valor real, **Reducir** lo sobre-diseñado, **Elevar** lo que hoy frustra al cliente y **Crear** un elemento inédito que genere el **valor ganador** diferencial. | Marco estratégico de innovación de valor | *Harvard Business Review* / INSEAD (*Blue Ocean Strategy*). | `supported_within_scope` | Conecta directamente con `MC-44` (salir del *mainstream* tibio sin caer en guerra de descuentos). |
| `MC-105` | **Riesgo Estratégico Asimétrico y Acotado (`O15` + `O06`):** asumir riesgo controlado buscando un ángulo o sub-nicho ganador es necesario para destacar y proteger margen, pero debe ejecutarse como **experimento `O15` acotado en presupuesto (`O06`) y con reglas de parada** frente al control actual, evaluando **CPQL**, cierre y contribución neta (`G11`). | Regla operativa de experimentación | Principios `G06`, `G09`, `G11`, `O15` y `ET01`–`ET06`. | `supported_within_scope` | **Aplicado en `buildValueInnovationBlueprint()`:** genera borrador `O15_Experiment` con techo de riesgo calculado sobre margen real (o bloquea gasto si faltan unit economics). |

---

## 3. Conflictos y Desambiguaciones (`CF-34` a `CF-35`)

| Conflicto | Tensión detectada | Regla operativa en CloseLoop |
|---|---|---|
| `CF-34` | Copiar exactamente lo que hace el líder del mercado (*me-too* seguro → guerra de precios y CPMs crecientes) vs diferenciarse con riesgo controlado en un nicho o promesa desatendida. | Mantener señales mínimas de confianza del nicho (`CF-29`), pero destinar 1–2 variantes de experimento (`O15`) a probar un **diferencial ERRC** respaldado por *Underserved Outcomes* (`MC-103`, `MC-104`). |
| `CF-35` | "Innovar" cambiando cosas que al cliente no le importan (novedad por ego / *AI slop*) vs resolver fricciones reales de alta importancia y baja satisfacción actual. | Exigir al menos evidencia cualitativa/cuantitativa (`reviews`, Reddit `Lote 04`, notas `lost` del CRM o entrevistas) antes de dar por validada una hipótesis de innovación (`G03`). |
