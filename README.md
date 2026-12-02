# CloseLoop

Herramienta interna y de agencia para convertir conocimiento revisado, contexto comercial y evidencia verificable en experimentos de captación, contenido audiovisual, seguimiento en CRM nativo y decisiones económicas auditables.

> **Principio central:** cerrar el ciclo completo entre anuncio → lead en CRM → venta confirmada → señal de calidad → contribución económica neta, sin inventar cifras ni confundir atención con ventas.

## Estructura del Repositorio

- `src/contracts/` — Contratos validados `O01`–`O32` y convenciones (`common.ts`)
- `src/business/` — Onboarding adaptable al instalar por negocio (`onboarding.ts`)
- `src/workflows/` — Almacén SQLite (`node:sqlite`) con aislamiento estricto por `business_id` e historial inmutable (`store.ts`)
- `src/crm/` — CRM nativo amigable para agentes de IA + interfaz opcional para conectores externos (`agent-crm.ts`)
- `src/policies/` — Compuerta de autorización, presupuestos, vigencia y `CapabilityProof` (`check.ts`)
- `src/connectors/` — Conectores reales para Apify (`apify/research.ts`), oEmbed público (`social/public-oembed.ts`), Meta Graph solo-lectura (`meta/read.ts`), HubSpot opcional (`hubspot/crm-adapter.ts`), ElevenLabs (`elevenlabs/audio.ts`) y servidor MCP local (`mcp/local-server.ts`)
- `src/media/` — Constructor determinista de proyectos HyperFrames con validación de zona segura `9:16` (`hyperframes-spec.ts`)
- `src/metrics/` — Motor económico `ET01`–`ET06` (`economics.ts`)
- `skills/` — 8 skills internas versionadas para agentes (`epistemic-honesty`, `agent-crm-ops`, `social-research`, `viral-edit-style`, `offer-and-psychology`, `meta-ads-execution`, `cro-and-whatsapp-funnels`, `experiment-economics`)
- `docs/` — Lotes de conocimiento `P0` (`lote-01` a `lote-04`), guía de cierre P0, arquitectura MCP y plan P1
- `tests/` — Suite TDD (`node:test`) cubriendo contratos, aislamiento, políticas, conectores, economía, CRM y MCP

## Comandos Verificados

```bash
npm install
npm run typecheck
npm test
npm run mcp:start
```

## Reglas Operativas (`G01`–`G16`)

Ver [AGENTS.md](./AGENTS.md). Secretos, tokens, sesiones y bases SQLite reales viven únicamente en `.env` y `private/` (excluidos de Git en `.gitignore`).
