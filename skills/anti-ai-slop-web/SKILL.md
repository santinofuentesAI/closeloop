---
name: anti-ai-slop-web
description: Guía obligatoria para diseñar y auditar páginas web, landing pages y UI de clientes sin estética "AI slop" (genérica/plantilla), integrando auditoría programática con brand_identity_audit (html_content / website_url) y seo_geo_audit.
---

# Anti-AI-Slop Web Design & Landing Quality Gate (CloseLoop)

Cuando construyas, rediseñes o audites una página web, landing page o aplicación frontend para un negocio en CloseLoop, **queda prohibido entregar plantillas genéricas ("AI slop")**. Toda página debe sentirse diseñada por un estudio humano para ese negocio concreto y pasar verificación automática antes de mostrarse al usuario.

---

## 1. Proceso Obligatorio en 2 Pasadas (Antes de Escribir Código)

1. **Brief y Punto de Vista (POV) propio:**
   - Identifica el modo de la superficie: **Persuadir** (landing / campaña), **Operar** (app / dashboard), **Leer** (docs / guía) o **Experiencia** (portafolio / showroom).
   - Define paleta 60-30-10 accesible (`WCAG >= 4.5:1` texto normal), 1–2 tipografías con carácter acorde al nicho (nunca `Inter` por defecto sin razón) y estructura de layout **sin repetir secciones idénticas**.
2. **Revisión Anti-Cliché:**
   - Si el plan resultante se parece al de cualquier otra SaaS o clínica genérica, cámbialo antes de programar. Deja que **un solo elemento visual** (fotografía real, tipografía display o demo interactiva real) lleve el protagonismo del primer pantallazo (*hero*).

---

## 2. Matriz de Prohibiciones ("Ban List" Anti-AI-Slop)

Rechaza y elimina cualquiera de estos delatores automáticos de código generado por IA:

- **Estructura y Tarjetas:**
  - Grillas simétricas repetidas de **3 tarjetas idénticas** (`ícono + título + 2 líneas`) como única arquitectura de página.
  - **Tarjetas anidadas** (*card-in-card*) o bordes de sombra gris suave idénticos en todo contenedor.
  - Números de sección decorativos (`01`, `02`, `03`) cuando el contenido no es realmente secuencial.
  - **Barras de estadísticas falsas o sin fuente** (*"99.99% uptime"*, *"10,000+ equipos"*, *"3x más rápido"*): viola tanto estética anti-slop como **honestidad epistémica (`G02`–`G04`)**.
- **Tipografía y Etiquetas:**
  - Etiquetas flotantes en **MAYÚSCULAS con tracking ancho (`ALL-CAPS eyebrow pill`)** encima de cada `<h1>`/`<h2>`/`<h3>`. Los títulos deben hablar por sí solos.
  - Resaltar una sola palabra del titular principal con degradado de color (`bg-clip-text text-transparent`) o cursiva cliché.
  - Usar tipografía **monoespaciada como disfraz "técnico"** fuera de código o cifras reales.
- **Superficies, Color e Iconografía:**
  - Orbes/manchas radiales morado-índigo brillantes (`radial-gradient` púrpura/neón) sobre fondo negro espacial.
  - **Emojis (`🚀`, `✨`, `🔥`, `💡`, `⚡`) usados como iconos de interfaz o viñetas.** Usar SVG vectoriales consistentes o iconos reales del producto.
  - Iconos decorativos de destellos (`sparkles`) para representar "IA".
  - Fondos crema `#F4F1EA` + terracota `#D97757` por inercia cuando el brief no lo pidió.
- **Copywriting (ES / EN):**
  - Palabras huecas: *"potencia tu negocio", "al siguiente nivel", "revolucionario", "de vanguardia", "sin fricciones", "unlock the power", "supercharge", "seamless", "game-changer", "tapestry", "delve"*.
  - Estructuras de plantilla: *"No es solo X, es Y"*, *"It's not just X, it's Y"*, *"En el mundo actual..."*, nombres ficticios cliché (*Acme, Nexus, Zenith, Lumen, Sarah J., Marcus*) o residuos (`Lorem ipsum`, `[Nombre]`, `{{variable}}`).

---

## 3. Piso Mínimo Técnico y Superficies de Navegador

- **Superficies del navegador:** estiliza `::selection`, `:focus-visible`, `scroll-behavior` respetando `@media (prefers-reduced-motion: reduce)` y `font-variant-numeric: tabular-nums` en precios/métricas.
- **Estados reales completos:** todos los controles interactivos tienen estados reales de `hover`, `active`, `focus-visible`, `loading` y `disabled` con mensajes de error claros.
- **Contrato estético `DESIGN.md` + Gate `sloplint` (patrón `anti-slop` / `hallmark` / `anti-slop-design`):**
  1. Antes de generar HTML/CSS de landing, define explícitamente un contrato visual propio (`paleta 60-30-10`, **prohibido `#6366f1` Tailwind indigo-500 y blobs radiales morado-cian**; prohibido `Inter`/`Roboto`/`Poppins`/`Space Grotesk` como default genérico; prohibidos bento-grids repetidos de 3 columnas iguales o `fade-in-up` idéntico por sección).
  2. Impón jerarquía estricta **1-a-3** (1 titular hero + 1 prueba real verificable + 1 acción principal conectada a CRM/WhatsApp).
  3. Registra selectores, handlers y formularios antes de refactorizar (`sloplint`) para nunca romper acciones al limpiar clichés de IA.
  4. En producción, usa el generador ejecutable **`brand_build_anti_slop_landing`** (`src/branding/landing-builder.ts`) que produce HTML WCAG AA + `/llms.txt` + `JSON-LD` + `DESIGN.md` + auditoría automática previa.

---

## 4. Compuerta Obligatoria en CloseLoop Antes de Entregar

Antes de aprobar cualquier HTML/CSS o URL pública:
1. Ejecuta **`brand_identity_audit`** pasando `html_content` (si es borrador HTML) o `website_url` (si ya está publicada) para validar contraste WCAG, tokens y el auditor **`slop_audit`** (`anti_slop_score`). Corrige cualquier señal detectada en `slop_audit.detected_signals`.
2. Ejecuta **`seo_geo_audit`** sobre la URL pública para confirmar indexabilidad real (`Googlebot`, `Bingbot`, `OAI-SearchBot`), JSON-LD sin claims inventados y `UTM` en Google Business Profile.
