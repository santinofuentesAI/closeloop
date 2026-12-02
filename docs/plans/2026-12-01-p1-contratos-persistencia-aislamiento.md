# Plan de Implementación P1 — Contratos (`O01`–`O32`), Persistencia SQLite y Aislamiento por Negocio

- **Spec de referencia:** Plan Maestro v1.0 (Secciones 2, 3, 4, 7.2, 7.3, 15, 16-P1) y Guía de Cierre P0 ([guia-maestra-conocimiento-y-cierre-p0.md](file:///home/santinofl/Proyectos/closeloop/docs/knowledge-review/guia-maestra-conocimiento-y-cierre-p0.md)).
- **Stack verificado en máquina:** Node `v26.11.1`, npm `12.2.1`, Git `2.56.0`.
- **Decisión de arquitectura para P1:** TypeScript estricto + `zod` para validación de contratos + SQLite local usando el módulo nativo `node:sqlite` de Node 26 (cero compilación nativa C++ frágil) o `vitest` / `node:test` para pruebas rápidas en TDD. *(Si el entorno usa `tsc --noEmit` + `node --test`, minimizamos dependencias externas y mantenemos el núcleo ligero y auditable).*
- **Objetivo de salida de P1:** Que un caso completo de negocio + conocimiento (`O01`, `O07`–`O14`) y trabajos persistentes (`O28`–`O30`) puedan crearse, validarse, guardarse y recuperarse en SQLite **con rechazo estricto de datos inválidos y aislamiento total entre negocios (`G01`)**, manteniendo secretos y datos privados fuera de Git.

---

## Pre-flight y Restricciones Globales Aplicables

- **G01:** Ningún objeto de negocio ni trabajo puede crearse o leerse sin `business_id` válido y coincidente.
- **G02 / G03 / G04:** Campos monetarios con `{ amount_minor: number (int), currency: string, scale: number }`; desconocidos como `null` + `missing_reason`; categorías de evidencia explícitas (`observed`, `measured`, `inferred`, `hypothesis`, `unverifiable`); fechas UTC RFC 3339.
- **G13 / P1:** Secretos, sesiones y bases de datos reales viven únicamente en rutas privadas excluidas por `.gitignore`; los tests usan bases temporales/en memoria y fixtures ficticios.

---

## Tareas del Subproyecto P1 (orden TDD: RED → GREEN)

### Tarea 1: Inicializar proyecto TypeScript, `.env.example` y verificación de `.gitignore`
**Archivos:**
- Crear: `package.json`, `tsconfig.json`, `.env.example`
- Verificar: `.gitignore`

**Pasos:**
1. Configurar `package.json` con `"type": "module"`, scripts `typecheck`, `test` (`node --test`), y dependencias mínimas (`typescript`, `zod`, `@types/node`).
2. Configurar `tsconfig.json` (`strict: true`, `noUncheckedIndexedAccess: true`, `module: "NodeNext"`, `target: "ES2024"`).
3. Crear `.env.example` solo con nombres de variables de configuración y rutas privadas (sin secretos).
4. **Verificación:** `npm run typecheck` y `git status` comprobando que `.env` / `private/` / `*.sqlite` permanecen ignorados.

---

### Tarea 2: Primitivas comunes y validadores globales (`src/contracts/common.ts`)
**Archivos:**
- Crear: `src/contracts/common.ts`
- Test: `tests/contracts/common.test.ts`

**Qué implementa:**
- Tipos base comunes a `O01`–`O32`: `id`, `workspace_id`, `schema_version`, `created_at` (UTC RFC 3339), `updated_at`, `created_by`.
- `MoneyValue` (`amount_minor` entero estricto, `currency` ISO-4217, `scale` entero ≥ 0) + helper `addMoney()` que **rechaza** sumar monedas o escalas incompatibles.
- `EvidenceState` (`observed | measured | inferred | hypothesis | unverifiable`).
- `NullableWithReason<T>` (`value: T | null`, `missing_reason?: string`) que exige `missing_reason` cuando `value === null`.
- **TDD:** escribir primero `tests/contracts/common.test.ts` probando rechazo de floats en `amount_minor`, suma de CRC + USD, fechas sin zona UTC y `null` sin `missing_reason` → ver fallar → implementar → ver pasar.

---

### Tarea 3: Contratos `O01`–`O32` por dominio (`src/contracts/*.ts`)
**Archivos previstos en Sección 16-P1:**
- `src/contracts/business.ts` (`O01 Business`, `O02 BrandProfile`, `O03 Offer`, `O04 Connection`, `O05 CapabilityProof`, `O06 AuthorizationPolicy`)
- `src/contracts/knowledge.ts` (`O07 KnowledgeSource`, `O08 SourceFragment`, `O09 MarketingClaim`, `O10 EvidenceItem`, `O11 ClaimReview`, `O12 OperatingRule`, `O13 ConflictCase`, `O14 KnowledgeBatch`)
- `src/contracts/experiments.ts` (`O15 Experiment`, `O16 MetricDefinition`, `O17 MetricObservation`)
- `src/contracts/media.ts` (`O18 CreativeBrief`, `O19 MediaAsset`, `O20 VideoProject`, `O21 CreativeVersion`)
- `src/contracts/ads.ts` (`O22 CampaignDraft`, `O23 CampaignDeployment`)
- `src/contracts/crm.ts` (`O24 Lead`, `O25 LeadEvent`, `O26 Sale`, `O27 CostEntry`)
- `src/contracts/operations.ts` (`O28 WorkflowRun`, `O29 ActionReceipt`, `O30 Incident`, `O31 DecisionReport`, `O32 EvaluationCase`)
- `src/contracts/index.ts` (registro unificado de los 32 esquemas)
- Test: `tests/contracts/schemas.test.ts`

**Reglas clave a validar en los contratos:**
- `O07 KnowledgeSource`: `business_id` solo puede ser `null` si `scope` es `workspace_reference` o `public_reference` (Sección 3.1).
- `O04 Connection`: nunca almacena contraseñas/tokens planos; solo `credential_reference`.
- `O11 ClaimReview.verdict`: enum estricto (`supported_within_scope | needs_context | testable_hypothesis | contradicted_within_scope | unverifiable`).
- `O12 OperatingRule.approval_status`: enum estricto (`draft | approved | suspended | superseded | withdrawn`).
- `O28 WorkflowRun.state`: enum estricto (`queued | validating | ready | running | verifying | completed | waiting_input | waiting_authorization | retry_scheduled | uncertain | failed | cancelled`), con restricción de que `completed` exige `output_ids.length > 0`.
- **TDD:** probar validez de los 32 objetos y casos de rechazo explícitos antes de construir el store.

---

### Tarea 4: Capa de persistencia SQLite recuperable y aislamiento por negocio (`src/workflows/store.ts`)
**Archivos:**
- Crear: `src/workflows/store.ts`
- Test: `tests/contracts/isolation.test.ts`

**Qué implementa:**
- Inicialización de esquema SQLite (`businesses`, `entities` indexado por `(workspace_id, business_id, object_type, id)`, `workflow_runs`, `workflow_transitions`, `revision_history`).
- Regla de inmutabilidad/revisión (Sección 3.1): los registros de eventos (`LeadEvent`, `ActionReceipt`, transiciones de `WorkflowRun`) conservan su contenido original; las correcciones de objetos revisables crean nueva revisión vinculada sin borrar el original (`KT09`).
- **Aislamiento estricto por negocio (`G01`, `AT01`, `KT07`):**
  - Toda lectura/escritura de objetos de negocio exige `workspace_id` + `business_id`.
  - Validación referencial cruzada: si un `Experiment`, `ClaimReview`, `CampaignDraft` o `WorkflowRun` del Negocio A intenta referenciar cualquier ID perteneciente al Negocio B, el store **lanza error estructurado `BusinessIsolationError`** antes de escribir.
  - Una fuente privada (`scope: "business_private"`) del Negocio A nunca es visible al consultar contexto del Negocio B.
- **TDD:** escribir `tests/contracts/isolation.test.ts` cubriendo:
  1. Rechazo de escritura sin `business_id` en objetos de negocio.
  2. Rechazo de referencia cruzada Negocio A → Negocio B.
  3. Invisibilidad de conocimiento privado entre negocios.
  4. Persistencia y recuperación completa de un `KnowledgeBatch` (`O07`–`O14`) y un `WorkflowRun` (`O28`–`O30`) tras reabrir la base SQLite desde disco (archivo temporal).
  5. Preservar historial al corregir una revisión (`KT09`).

---

### Tarea 5: Casos semilla de conocimiento (`tests/knowledge/kt-baseline.test.ts`)
**Archivos:**
- Crear: `tests/knowledge/kt-baseline.test.ts`

**Qué prueba:**
- Automatizar la validación estructural sobre el store de `P1` para casos clave de `KT01`–`KT12` (p. ej. `KT05` detección de fuente duplicada por `content_hash`, `KT07` aislamiento privado, `KT09` nueva revisión preservando original, `KT10` suspensión de regla retirada, `KT11` hipótesis vs eficacia demostrada).

---

### Tarea 6: Verificación final de P1 y revisión de código
- Ejecutar `npm run typecheck` y `npm test` (todos los tests en verde sin skips).
- Verificar con `git status` que no existan secretos, sesiones ni archivos `.sqlite` sin ignorar.
- Emitir resumen de salida de P1 con evidencia de comandos y resultados reales observados.
