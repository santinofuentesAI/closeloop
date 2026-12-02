---
name: agent-crm-ops
description: Operación segura del CRM nativo en SQLite (y conector opcional a HubSpot) para agentes de IA. Exige business_id estricto, idempotencia y confirmación verificable de ventas.
---

# Operación de CRM Amigable para Agentes (`G01`, `O24`–`O26`, `AT08`, `AT18`)

## Flujo Obligatorio
1. **Aislamiento (`G01`):** Toda lectura o escritura exige `workspace_id` y `business_id`. Si falta el negocio, rechaza la operación.
2. **Solo consultar resúmenes seguros:** Usa `AgentCrm.getAgentSummary()` antes de pedir detalles; detecta `missing_business_fields` y comunica al usuario qué falta (ej. costo variable, capacidad semanal).
3. **Captura idempotente (`AT08`):** Al recibir un lead desde WhatsApp (`ctwa_clid`), Instant Form (`lead_id`) o formulario web, pasa siempre un `idempotency_key` único. Captura `self_reported_attribution` (*"¿Cómo nos conociste?"*) cuando esté disponible (`MC-35`, `MC-63`).
4. **Calificación explícita:** Actualiza estados (`received` → `validated` → `contact_attempted` → `contacted` → `qualified` → `quoted` → `won`/`lost`) con `evidence_reference` real (ID de mensaje/llamada). Si falta un dato de calificación, marca `pending_customer`, nunca descalifiques automáticamente.
5. **Ventas verificables (`AT18`):** Está **prohibido** registrar `O26 Sale` por interpretar entusiasmo o interés en un chat. Exige `confirmation_basis` verificable (`crm_human_confirmed_invoice`, `payment_gateway_receipt`, `pos_or_erp_sync`, `signed_contract_verified`).
6. **HubSpot opcional:** Solo sincroniza vía `CrmSyncAdapter` si el negocio tiene `O04 Connection` y `O05 CapabilityProof` verificados para HubSpot.
