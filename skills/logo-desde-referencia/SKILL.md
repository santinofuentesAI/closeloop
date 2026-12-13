---
name: logo-desde-referencia
description: >-
  Compone un wordmark en SVG con tipografía de licencia y rechaza íconos
  geométricos, sellos de círculos y anuncios hechos pegando el logo sobre una
  foto generada. Úsala cuando pidan logo, branding, tipografía, SVG o anuncio
  de un negocio. No copia marcas ajenas ni marca el archivo como aprobado.
---

# Logo desde referencia

El nombre es el logo. Un modelo de imagen no escribe las letras.

## Prohibido entregar

Estas piezas ya se entregaron y están mal. No se vuelven a hacer.

- Un ícono de formas básicas (óvalo, trapezoide, gajo, franjas, aro) dentro de uno o dos círculos.
- Una foto generada del plato con el cuadrado del logo pegado abajo.
- Letras dibujadas por el modelo de imagen, incluido un signo de centavo en vez de la palabra colones.
- El trazo, el nombre o el SVG de otra marca. Café Plantel, Café Valendra, Glunos y La Erre se miran para ver proporción y tipo. No se calcan.

## Qué sí

1. Busca la carta o una nota pública del local. El texto del logo solo usa un plato o un precio que esa fuente publicó.
2. Elige una familia de `src/branding/fonts` (Fraunces, Newsreader, Oswald, Source Serif 4). El lugar va en Source Sans 3 ExtraLight. Las cinco son SIL Open Font License 1.1: el cartel, el logo y el anuncio se pueden usar y vender. No se vende el archivo `.ttf` solo, y una fuente modificada no conserva el nombre reservado. No se agrega al directorio una fuente de uso personal.
3. Compón el nombre grande, una línea fina, el lugar debajo. Contraste del nombre sobre el papel ≥ 4.5.
4. Un dibujo entra solo si es un `<path>` de un dibujo, sin `<circle>` y sin `<image>`. `buildColorLogo` lo rechaza si no cumple.
5. Rasteriza con rsvg-convert y abre el PNG. Si parece un ícono o una foto falsa, no lo muestres.

`official_logo` queda en false. El negocio no entregó el archivo.

## Anuncio

Es el mismo cartel: papel, nombre, lugar y, si existe, la frase de precio escrita por quien llama. No hay foto de fondo.
