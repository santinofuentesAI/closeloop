---
name: collage-editorial-motion-video
description: Sistema profesional de producción de Reels, Shorts y TikToks 9:16 (1080x1920 @ 60fps) en estilo Motion Graphics "Collage Editorial / Smooth" (referente Doctor Doom / RUSH). Cubre guion por bloques, regla 1-idea-1-pantalla sincronizada a milisegundos de voz, selección de objetos que actúan cada frase, recortes monocromos tintados nacidos desde abajo, coordenadas exactas (Instrument Serif Italic + Inter), física de cámara (curva frena(x, 9.5), focus pull 22px->0, push +7.5%, temblor de mano), mezcla de audio multi-tramo con ducking y hoja de control QA.
---

# Collage Editorial Motion Video — Sistema Smooth (`1080×1920 @ 60fps`)

Esta skill transforma una **historia real o dato de negocio verificado (`G02`/`G04`)** + voz en off en un video vertical editorial de retención extrema desde el segundo 1 (`cada frase de la voz = una pantalla animada con recorte, palabra clave gigante y golpe de sonido`).

---

## 1. Arquitectura Narrativa y Reglas de Corte (Antes de Animar)

1. **Estructura de Guion en 5 Actos (45s estándar · 10–15s demo rápido):**
   - **Acto 1 (`0–20%`):** Algo que no cierra (un hecho real verificable que suene imposible).
   - **Acto 2 (`20–45%`):** El problema / la prueba y quién apostó igual.
   - **Acto 3 (`45–65%`):** Un secreto poco conocido y una pregunta directa.
   - **Acto 4 (`65–85%`):** La revelación con fecha, hora o cifra exacta verificada (`G02`/`G04`).
   - **Acto 5 (`85–100%`):** Qué tiene que ver con quien mira + 1 solo CTA claro.
   - *Estilo de redacción:* Frases cortas (`< 10 palabras`). Nunca inventar cifras ni historias.
2. **Reglas Duras de Pantalla (`1 Idea = 1 Pantalla`):**
   - Duración por pantalla: **`0.8s a 2.8s`** (la mayoría entre `1.0s` y `2.0s`).
   - **Anticipación exacta:** cada corte visual entra **`0.1s` ANTES** de la primera palabra de su frase (`t_corte = t_primera_palabra - 0.10`).
   - **Palabra clave (`clave`):** 1 o 2 palabras máximo que cambian el sentido de la frase.
   - **Cero repetición y cero texto fantasma:** cada frase aparece **una sola vez** en todo el video; **jamás escribas nada en pantalla que la voz no esté diciendo**.
   - **Ritmo Luz/Oscuridad y Tipos de Toma:**
     - **~35% de pantallas oscuras (`oscura: true`)** reservadas exclusivamente para golpes fuertes (revelación, cifra shock, nombre clave); el resto sobre **papel editorial claro**.
     - Alterna **persona recortada → objeto simbólico → pantalla completa / noticia**, máximo 3 seguidas del mismo tipo.
     - **`TODO EN MAYÚSCULA`** únicamente en los golpes dramáticos más grandes (`PRECIO`, `RIESGO`, `11 AÑOS`, `CÁRCEL`).

---

## 2. Regla de Selección Visual: "La Imagen Actúa la Frase, No la Decora"

| Qué dice la frase | Qué se muestra exactamente |
|---|---|
| **Nombra a alguien / protagonista** | Esa persona o animal **recortado** (`pro-cutout-and-compositing`), en movimiento. |
| **Pasó de verdad (hecho / noticia)** | La **prueba literal**: recorte de periódico, foto real de archivo, fachada, documento. |
| **Es una idea abstracta** | Un **objeto físico que la actúe**: *Riesgo* → carta comodín; *Tiempo* → reloj de arena; *Secreto* → estatua pidiendo silencio; *Decisión* → silla vacía; *Fin* → TV apagándose; *Te toca* → mano señalando. |
| **Es algo enorme / múltiple** | Pared o grilla de escenas múltiples. |
| **Hace una pregunta (`¿Cuál?`)** | Silueta vacía / signo / espacio sin respuesta. |
| **Nombre clave o revelación** | Pantalla **oscura** (`oscura: true`) + palabra clave gigante en `--luz`. |

### Tratamiento Fotográfico Editorial
1. Quita el fondo con **alpha matting limpio** (sin halos ni agujeros — sigue `skills/pro-cutout-and-compositing/SKILL.md`).
2. Convierte el sujeto a **escala de grises editorial de alto contraste** y aplícale el **tinte monocromático** de la paleta (o B&N puro con **1 detalle en `--color`**).
3. **Regla anti-pegatina:** todo sujeto vertical de pie o apoyado **nace desde abajo fuera del cuadro (`+100px` por debajo del borde `y = 1920`)**. Jamás dejes el cuerpo flotando con franja vacía abajo.

---

## 3. Coordenadas Maestras y Sistema Tipográfico (`1080 × 1920`)

### Paleta CSS de Sistema (100% Adaptable a Cualquier Marca, Nicho y Color)
**Nunca fuerces verde.** Adapta `--papel`, `--fondo-oscuro`, `--color`, `--luz` y `--tinta` a la identidad exacta que pida el usuario (verificando siempre contraste **WCAG AA `>= 4.5:1`** entre `--color`/`--papel` y `--luz`/`--fondo-oscuro`):

| Nicho / Mood | `--papel` | `--fondo-oscuro` | `--color` (sobre claro) | `--luz` (sobre oscuro / `encima`) | `--tinta` |
|---|---|---|---|---|---|
| **Editorial / Documental** | `#e9e6de` | `#0c120d` | `#1c6a2c` (esmeralda) | `#a9f2a4` | `#19211b` |
| **Finanzas / B2B / Legal** | `#eef1f6` | `#0b1220` | `#1d4ed8` (cobalto) | `#93c5fd` | `#111827` |
| **Fitness / Urgencia / Comida** | `#f5f0ea` | `#120b0b` | `#b91c1c` (carmesí) | `#fca5a5` | `#1a1111` |
| **Inmobiliaria / Lujo / Café** | `#f2ece3` | `#16120e` | `#9a3412` (terracota) o `#78582c` | `#e4c490` | `#1f1914` |
| **Tech / IA / Creator Moderno** | `#f0eff5` | `#0d0b14` | `#5b21b6` (índigo) | `#c4b5fd` | `#14121f` |
| **Salud / Clínica / Minimal** | `#f2f6f5` | `#091414` | `#0f766e` (teal) | `#99f6e4` | `#111d1c` |

```css
:root {
  --papel: #e9e6de;        /* cambiar según marca/nicho */
  --fondo-oscuro: #0c120d; /* cambiar según marca/nicho */
  --color: #1c6a2c;        /* palabra clave sobre papel claro (contraste >= 4.5:1) */
  --luz: #a9f2a4;          /* palabra clave sobre fondo oscuro o encima: true */
  --tinta: #19211b;        /* texto chico sobre papel claro */
}
```

### Variables Configurables por Pedido (Brief Dinámico)
Al iniciar un video nuevo, acepta y aplica estos parámetros del usuario sin valores fijos:
- **`tema` / `historia`:** noticia verificada, historia de marca, oferta real o caso de cliente (`G02`/`G04`).
- **`paleta` / `colores`:** hex primarios de la marca o preset de la tabla superior (`duotone` monocromático + 1 color de acento).
- **`formato` / `duracion`:** `9:16` (`1080×1920`, default Reels/Shorts/TikTok), `4:5` (`1080×1350`) o `16:9` (`1920×1080`); `10s` demo rápido o `30–50s` completo.
- **`voz` / `acento` / `velocidad`:** voz real del cliente, `ElevenLabs` o `edge-tts` (`es-AR`, `es-MX`, `es-ES`, `es-CR`, etc.).
- **`ritmo` / `energia`:** documental pausado (`1.6–2.4s/pantalla`), viral rápido (`0.9–1.6s/pantalla`) o épico cinematográfico.
- **`tipografia`:** default `Instrument Serif Italic` + `Inter`; intercambiable por cualquier par OFL (`Playfair Display` + `Poppins`, `Cinzel` + `Montserrat`, `Anton` + `Inter`).
- **`musica_y_sfx`:** intensidad de tensión, silencios dramáticos y nivel final del master (`-1.5 dBFS` peak recomendado para redes).

### Tipografía Exacta (Google Fonts OFL)
- **Palabra clave (`clave`):** `Instrument Serif` en **itálica** (`Instrument Serif Italic`, Google Fonts gratis; `letter-spacing: -0.02em`, `line-height: 0.90`).
- **Texto chico (`chico`):** `Inter` (`Medium 500` / `SemiBold 600`, `letter-spacing: -0.01em`).

### Geometría Vertical Exacta (`1080 × 1920`)
| Elemento | Posición Y | Alto / Tamaño | Reglas |
|---|---|---|---|
| **Texto chico (`chico`)** | `y = 200px` | `66–90px` | Ancho máximo **`860px`** (mínimo `110px` margen a cada lado). |
| **Palabra clave (`clave`)** | `y = 290px` (o abajo `y ≈ 1330` en modo `encima: true`) | `230–560px` | Ancho máximo **`860px`**. Si pisa encima del sujeto (`encima: true`), usar `--luz` claro + sombra proyectada oscura para lectura 100%. |
| **Anillo / ornamento detrás** | Centro `(540, 900)` | Diámetro `~1080px` | Círculo fino punteado/editorial + destellos `✦` sutiles detrás del sujeto. |
| **Sujeto recortado** | Empieza en `y = 560–700px` | Sangra `y > 2020px` (`+100px` fuera abajo) | Profundidad `z` entre `0.0` y `1.0`. Nunca tapa letras clave sin activar `encima: true` con contraste. |

---

## 4. Motor Físico de Animación (`Que Todo Respire` @ `60fps`)

**Principio absoluto:** *Nada entra deslizándose rígido ni queda quieto un solo frame.*

```javascript
// Curva exponencial de frenado largo (entra explosivo, frena orgánico)
const frena = (x, a = 9.5) =>
  x >= 1 ? 0 : (2 ** (-a * x) - 2 ** -a) / (1 - 2 ** -a);
```

Parámetros obligatorios por pantalla:
1. **Entrada con zoom:** `zoom = 1 + 1.25 * frena(t / dur, 9.5)` (baja de `2.25 → 1.0` rápido al inicio y frena largo).
2. **Desenfoque al entrar (*focus pull*):** `blur` baja de **`22px → 0px`** en los primeros **`0.36s`**, quedando nítido justo al golpear la palabra clave.
3. **Empujón en la palabra clave (`empuja`):** en el timestamp exacto de la palabra clave, la cámara da un push adicional de **`+7.5%`** suave durante **`0.42s`**.
4. **Cámara viva continua:** acercamiento constante del **`+5%`** durante toda la pantalla.
5. **Temblor orgánico de mano (*handheld float*):** deriva multi-sinusoidal suave de hasta **`±20px`** en X/Y y **`±0.2°`** en rotación durante toda la escena.
6. **Tipografía sincronizada (`palabras.json`):** el texto aparece letra por letra / palabra por palabra (`0.03s` de desfase por carácter) sincronizado al segundo exacto en que se pronuncia.
7. **Destello de transición al salir (`flash`):** suave destello luminoso en los últimos **`0.20s`** de la pantalla.
8. **Exportación:** `60 cuadros por segundo`, H.264 `yuv420p` (`CRF 16–18`).

---

## 5. Ingeniería de Sonido (`El Sonido Hace la Mitad`)

1. **Transcripción / Timestamps exactos:** antes de editar, obtén el JSON palabra-a-palabra con el segundo exacto (`edge-tts WordBoundary` o `Whisper` — equivalente a `palabras.json`).
2. **Cinco golpes base + SFX literales (nunca repetir el mismo golpe dos veces seguidas):**
   - `golpe` (impacto sub-bass + punch)
   - `pasada` (whoosh corto de aire en cambios de escena)
   - `subida` (riser antes de las 2 revelaciones grandes)
   - `clic` (micro-tic sutil por palabra / subtítulo)
   - `latido` (para tramos de secreto / tensión)
   - *SFX literales por acción:* reja → metal, foto → papel crujiente, tele → apagón eléctrico.
3. **Alineación por pico, NO por `t = 0`:** coloca cada archivo SFX de forma que su **pico de amplitud máxima** caiga exactamente en el timestamp del corte o palabra clave.
4. **Tabla de Niveles (`dBFS`) y Ducking:**
   - **Voz en off (ancla):** `-12 dBFS` (siempre inteligible).
   - **Música:** cuenta la historia por tramos (baja con envolvente suave cuando habla la voz, **sube en `silencios`**, se corta por completo antes de una pregunta o entra golpe completo en la revelación).
   - **La revelación:** `-11 dBFS`
   - **Clave fuerte:** `-12 a -13 dBFS`
   - **Clave normal:** `-14 a -16 dBFS`
   - **Corte sin clave:** `-22 dBFS`
   - **Clic por palabra:** `-24 a -28 dBFS`
   - **Master Limiter:** techo `-1.0 dBTP` para cero saturación.

---

## 6. Lista de Control QA Obligatoria (Hoja de Revisión Visual antes de Exportar)

Renderiza primero una **hoja de revisión (`5_revisar.py` / contact sheet con todas las pantallas en su punto de foco)** e inspecciónala visualmente con `read_file`:
- [ ] **Ningún título cortado ni pegado al borde** (`ancho <= 860px`).
- [ ] **Ninguna letra tapada por el sujeto** (si pisa el sujeto, activar `encima: true` con `--luz` + sombra).
- [ ] **Ningún recorte con agujeros ni halo** alrededor de pelo o contorno.
- [ ] **Ninguna franja vacía abajo** (todo sujeto nace desde fuera del borde inferior `+100px`).
- [ ] **Cada palabra aparece cuando se dice** (corte `0.1s` antes).
- [ ] **Cada frase aparece una sola vez** y coincide exactamente con lo que dice la voz.
- [ ] **La voz se entiende todo el tiempo** sobre música y golpes.
- [ ] Si ves un fallo, **arréglalo y añade la regla aprendida aquí** antes de volver a exportar.

---

## 7. Correcciones Aprendidas en Producción (No Repetir)
- **Nunca dejar cielos claros en pantallas `oscura: true`:** si la foto de fondo tiene un cielo luminoso que compite con `--luz`, oscurecer la mitad superior con curva vertical antes de colocar la tipografía (contraste `>= 7:1`).
- **Nunca dejar manchas/franjas rectangulares en escenas con niebla sobre `--papel`:** llevar el blanco de la niebla exactamente al RGB de `--papel` y extender el suelo hasta pasar el borde inferior (`+100px`) sin cortar en el aire.
- **Nunca dejar un hombro o lomo cortado en línea vertical recta:** si la foto original recorta un costado del sujeto, anclarlo al borde lateral con *feather* cosenoidal + degradado de sombra direccional (`x_shadow`), o cambiar de fotografía.
- **Calibrar el master de audio a `-1.5 dBFS` peak** después de mezclar voz (`-12 dBFS`), *ducking* y SFX alineados por pico transitorio, para que no suene bajo en móvil.
- **Separar aún más las transiciones visuales (nivel 10/10):** para evolucionar de un buen avance a calidad cinematográfica de agencia, combinar en las escenas futuras: (1) *parallax* real entre anillo, texto y sujeto en capas `z` independientes (no solo zoom de imagen compuesta), (2) animación carácter-por-carácter (`0.03s` stagger) real sobre el texto chico/clave y (3) recortes con `BiRefNet`/GPU o fotografías con fondo neutro limpio cuando el sujeto sea complejo.
