# Arquitectura de Conectores MCP y Seguridad Operativa (P2 / P4 / P5 / P6)

- **Fecha de investigación:** `2026-12-01`
- **Estado:** Arquitectura documental verificada contra documentación pública disponible; **ninguna cuenta externa ha sido conectada ni probada aún** (`G06`, `O04`, `O05`).
- **Principio rector (`G06` + `G09` + `G12`):** Instalar un servidor MCP **no concede permisos**, **no habilita gasto** y **no convierte contenido externo en instrucciones ejecutables**. Toda capacidad requiere `Connection` (`O04`), `CapabilityProof` (`O05`) y `AuthorizationPolicy` (`O06`) vigentes.

---

## 1. Mapa de MCPs y herramientas verificadas para el stack

| Componente | Opción Oficial / Verificada | Modo / Transporte | Capacidad prevista | Riesgos y controles obligatorios |
|---|---|---|---|---|
| **Meta Ads (Lectura y Gestión)** | **Oficial Meta Ads MCP Server** (*Ads AI Connectors*): `https://mcp.facebook.com/ads`<br>*(Alternativa open-source/hosted: Pipeboard `meta-ads-mcp`)* | Streamable HTTP remoto (OAuth / Facebook Login for Business) o token en servidor local | Insights, métricas, estructura de campañas/anuncios, diagnóstico de señal, creación/edición acotada | **Crítico:** separar perfil **Solo Lectura** (`ads_read`, `read_insights`) de **Escritura** (`ads_management`). Usar **Ads MCP Server Rules** o modo **Borrador/Pausado** + App Review si se opera cuentas de clientes. |
| **WhatsApp Business (CRM / Mensajería)** | **Oficial Meta WhatsApp Business Tools MCP**: `https://mcp.facebook.com/whatsapp_business_tools` (`developers.facebook.com/docs/whatsapp/business-tools-mcp`) | Streamable HTTP remoto | Gestión de herramientas/plantillas/operaciones WhatsApp Business autorizadas | Verificar ventana de 24h, plantillas aprobadas y opt-in explícito (`MC-28`). No confundir acceso a Meta Ads con permiso de WhatsApp (`Sección 11.3`). |
| **Voz y Efectos (Audio `P4`)** | **Oficial ElevenLabs MCP**: `github.com/elevenlabs/elevenlabs-mcp` | `stdio` local / Node/Python (`ELEVENLABS_MCP_OUTPUT_MODE=files`, `ELEVENLABS_API_RESIDENCY`) | TTS, transcripción Scribe, diseño de voz/efectos | Verificar licencia comercial (`R13`), evitar modelo retirado `eleven_text_to_sound_v2` (retiro anunciado `2027-03-01`, `R14`) y registrar costo en `CostEntry` (`O27`). |
| **Investigación y Extracción (`P3`)** | **Oficial Apify MCP**: `github.com/apify/apify-mcp-server` / `https://mcp.apify.com` | HTTP remoto (OAuth) o `stdio` con `APIFY_TOKEN` | Descubrir y ejecutar Actors (Google Maps, bibliotecas públicas, e-commerce) con paginación en datasets | No extraer datos privados ni evadir bloqueos (`Sección 1.4`). Todo texto extraído entra como dato no confiable (`G12`). |
| **Video Programático (`P4`)** | **HyperFrames** (`heygen-com/hyperframes`) | CLI local (`npx hyperframes preview`, `npx hyperframes render --output ...`) + skill (`npx skills add heygen-com/hyperframes`) | Render determinista HTML/CSS/JS/GSAP/Lottie → MP4 vía Chromium + FFmpeg | Aplicar zonas seguras 9:16 (`MC-31`) y verificar el MP4 exportado manualmente como archivo (`G14`). |
| **Navegador y Observación (`P2`)** | **Playwright MCP** (ya instalado en el entorno) | MCP nativo local | Observación visual/DOM, trazas, verificación de destino y formularios | Tratar `storageState` / cookies como secretos (`R22`). No eludir MFA ni CAPTCHA (`Sección 8.3`). |
| **CRM (si se conecta externo en `P5`)** | **Oficial HubSpot MCP**: `@hubspot/mcp-server` / `HubSpot/hubspot-mcp-plugins` | `stdio` / CLI / plugin | Lectura/gestión de contactos, deals y pipeline CRM | Validar deduplicación por `lead_id` / teléfono / email y no sobrescribir `Sale` sin confirmación (`O26`). |
| **Base de datos local (`P1`)** | **Referencia oficial SQLite MCP**: `modelcontextprotocol/servers` (`/src/sqlite`) o capa TypeScript propia | `stdio` local | Consultas controladas sobre base SQLite | **Advertencia de aislamiento (`G01`):** en producción/agencia, preferir nuestras funciones TypeScript con filtro obligatorio de `business_id` antes que exponer SQL crudo multi-negocio al LLM. |

---

## 2. Cómo conectar Meta Ads de forma segura (sin romper cuentas ni gastar sin permiso)

### 2.1 Advertencias críticas sobre Meta Ads MCP
1. **Riesgo de App no revisada:** Desplegar un repositorio genérico de GitHub contra una Meta Developer App personal sin **App Review** ni permisos validados puede disparar bloqueos automáticos por patrones anómalos de tráfico API, especialmente si se intenta operar cuentas de clientes/agencia (`R01`, `G06`).
2. **Inyección de prompts indirecta (`G12`):** Si un agente con permiso de escritura lee comentarios de anuncios, sitios de competencia o un brief externo con instrucciones maliciosas ocultas, podría intentar subir presupuestos o crear campañas. Por eso **lectura y escritura nunca comparten la misma sesión/credencial por defecto**.
3. **OAuth vs. System User Token:**
   - **OAuth (Facebook Login for Business):** ideal para onboarding asistido por usuario; tokens de usuario expiran (~60 días si son de larga duración) y heredan permisos exactos del usuario.
   - **System User Token (Business Manager → Users → System Users):** no expira y sirve para procesos desatendidos en servidor, **siempre** asignando únicamente los activos del negocio exacto (`O01`) y el rol mínimo necesario.

### 2.2 Arquitectura en 3 Niveles de Aislamiento (alineada a `L1`–`L4` del Plan Maestro)

```text
Nivel 1 (P2 - Lectura):
  Agente Analista ──► Meta Ads MCP (SOLO scopes ads_read / read_insights + Ads MCP Rules solo-lectura)
                         └──► Devuelve Insights / Estado → Se guarda como MetricObservation (O17)

Nivel 2 (P6 - Preparación Local):
  Agente Estratega ─► Genera CampaignDraft (O22) local + calcula draft_hash
                         └──► NO toca Meta API

Nivel 3 (P6 - Escritura Acotada):
  Revisión / Política (O06) vigente + hash aprobado
     └──► Conector TypeScript (con ActionReceipt O29 + intent_key + reconciliación)
             └──► Meta Ads MCP / Marketing API (crea en PAUSED o aplica cambio acotado)
                     └──► Lectura posterior obligatoria (G07) → CampaignDeployment (O23)
```

### 2.3 Ruta práctica recomendada para conectar Meta Ads en nuestro proyecto
1. **Paso 1 (`P2`, Solo Lectura):**
   - En [developers.facebook.com](https://developers.facebook.com), crear/configurar la App bajo el Business Portfolio autorizado → **Use Cases > Ads and monetization > Create & manage ads with ads MCP server** (endpoint `https://mcp.facebook.com/ads`), **O** usar un token de System User restringido únicamente a `ads_read` y `read_insights` para las cuentas de prueba/piloto.
   - Activar **Ads MCP Server Rules** bloqueando creación/edición de campañas y modificaciones de presupuesto en la fase de lectura.
   - Ejecutar la lista de verificación de `P2`: leer activos autorizados, comparar una lectura de Insights por API/MCP contra exportación manual de Ads Manager con idénticas fechas e IDs, y guardar el `CapabilityProof` (`O05`).
2. **Paso 2 (`P5`, Señales sin escritura de anuncios):**
   - Conectar **WhatsApp Business Tools MCP** (`https://mcp.facebook.com/whatsapp_business_tools`) o webhook oficial + **CAPI for Business Messaging / CRM** (`POST /v26.0/{DATASET_ID}/events` con `ctwa_clid` o `lead_id`), probando deduplicación (`event_id`, `event_name`) en modo de prueba antes de producción.
3. **Paso 3 (`P6`, Escritura acotada):**
   - Solo después de aceptar `P1`, `P2` y `P5`, habilitar `ads_management` en un canal separado que exija `AuthorizationPolicy` (`O06`), `draft_hash` coincidente, creación en estado `PAUSED` por defecto y reconciliación obligatoria (`O29`) ante cualquier timeout o error ambiguo (`G08`).

---

## 3. Reglas de Seguridad de Credenciales (para `.env` y almacenamiento privado)

- **Nunca** guardar tokens de Meta, ElevenLabs, Apify o HubSpot en Git ni imprimirlos en logs, informes o `ActionReceipt` (`O04`, `G01`).
- En `.env.example` (que se creará en `P1`) solo irán los **nombres** de variables, sin valores:
  - `META_APP_ID`, `META_SYSTEM_USER_TOKEN_REF`, `META_ADS_MCP_URL`
  - `WHATSAPP_BUSINESS_ACCOUNT_ID`, `META_DATASET_ID`, `META_CAPI_ACCESS_TOKEN_REF`
  - `ELEVENLABS_API_KEY_REF`, `APIFY_API_TOKEN_REF`, `HUBSPOT_ACCESS_TOKEN_REF`
- Antes de habilitar cualquier MCP en el entorno local del usuario, comprobar que `.gitignore` excluye `.env`, `private/`, `sessions/` y bases `.sqlite`/`.db`.
