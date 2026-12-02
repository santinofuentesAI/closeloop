---
name: cro-and-whatsapp-funnels
description: Diseño y optimización de embudos de captación (Click-to-WhatsApp, Instant Forms y Landing Pages) con transparencia de precios, triaje, cumplimiento 24h y atribución auto-reportada.
---

# Embudos CRO, Formularios y WhatsApp en LatAm (`P3` / `P5`)

## Selección de Destino (`MC-11`, `MC-25`, `CF-08`)
- **Click-to-WhatsApp dedicado (prioritario en CR/LatAm):** solo si hay capacidad real de respuesta rápida + triaje de 3 preguntas estructuradas y **rango de precio transparente** (en CRC/USD según negocio).
- **Landing Page / Multi-step (Baymard / CXL):** preferir pasos progresivos cuando se requieren >4–5 campos; medir **calificados por cada 100 clics**, nunca CVR bruto sin filtro.
- **Instant Form ("Mayor Intención"):** útil si no hay web rápida, incluyendo 1–2 preguntas calificadoras obligatorias para frenar envíos accidentales.

## Arquetipos de Embudo por Cliente (`funnel_design_client` / `funnel_audit_and_board`)
1. `whatsapp_direct_ctwa`: Anuncio / GBP / Reel → WhatsApp (`ctwa_clid`) → Triaje ≤5 min → Cotización/Pago directo (SINPE/Yappy/Link) → Entrega → Reseña GBP.
2. `landing_vsl_call`: Anuncio / Search / ChatGPT → Landing SSR con precio/rango claro → Pre-calificación/Agenda → Cita/Llamada SPIN → Propuesta *Good-Better-Best*.
3. `lead_form_to_appointment`: Instant Form → Confirmación instantánea + recordatorios anti *no-show* (24h y 2h) → Cita presencial/virtual → Venta verificada.
4. `ecommerce_self_serve`: Anuncio / Social Search / SEO → Ficha SSR (JSON-LD + reseñas + envío) → Checkout local → Recuperación opt-in de carrito.

Usa `funnel_audit_and_board` para detectar en qué escalón está la mayor fuga (`captura → contacto → calificación → cotización → cierre`), ver el tablero Kanban sin PII y comparar fuentes reales (`meta_ctwa`, `google_search`, `google_business_profile`, `chatgpt_search`, `social_organic`).

## Reglas Obligatorias de Confianza y Señales
1. **Prohibido `"Precio por inbox"` por defecto (`MC-61`, `CF-18`):** los usuarios reales en LatAm lo asocian con trampa o pérdida de tiempo; mostrar precio o piso claro salvo experimento `O15` explícito midiendo CPQL/cierre.
2. **Atribución Auto-Reportada (`MC-35`, `MC-63`):** capturar *"¿Cómo nos conociste?"* (`self_reported_attribution`) para detectar tráfico *Search Later* y *Dark Social*.
3. **Señales Meta (`MC-12`, `MC-13`):** almacenar `lead_id` o `ctwa_clid` (ventana 7 días para Business Messaging) y deduplicar con `event_id` + `event_name`.
4. **Cumplimiento WhatsApp Business API (`MC-28`):** fuera de las 24h desde el último mensaje del usuario, solo usar **plantillas aprobadas** con `consent_basis` explícito y opción `STOP`.
5. **SLA por canal (`MC-17`):** medir tiempo a la **primera atención efectiva** en el canal elegido (WhatsApp/chat o llamada), sin llamadas invasivas a leads informativos.
