---
name: Tribuna (nombre provisorio, configurable con VITE_BRAND_NAME)
description: La web de un fotógrafo de eventos deportivos. Los clientes buscan su evento, miran las fotos gratis con marca de agua y desbloquean las suyas con coins cargadas por transferencia. Mundo visual "estudio nocturno": fondo negro azulado, neón cian, violeta y una escena 3D en el inicio.
colors:
  paper: 'oklch(0.145 0.012 265)'
  paper-raised: 'oklch(0.185 0.014 265)'
  paper-sunken: 'oklch(0.205 0.016 265)'
  ink: 'oklch(0.96 0.005 265)'
  ink-soft: 'oklch(0.8 0.015 265)'
  ink-muted: 'oklch(0.68 0.02 265)'
  rule: 'oklch(0.28 0.02 265)'
  line: 'oklch(0.36 0.025 265)'
  club: 'oklch(0.52 0.25 278)'
  club-deep: 'oklch(0.44 0.23 278)'
  club-soft: 'oklch(0.27 0.08 278)'
  neon: 'oklch(0.87 0.15 195)'
  ticket: 'var(--color-neon)'
  night: 'oklch(0.1 0.01 265)'
  danger: 'oklch(0.72 0.17 25)'
  ok: 'oklch(0.8 0.15 155)'
  whatsapp: '#25d366'
typography:
  display:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontWeight: 820
    lineHeight: 0.95
    letterSpacing: '-0.025em'
    fontVariation: "'wdth' 118"
    textTransform: uppercase
  numeral:
    fontFamily: 'Archivo Variable'
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 112"
  body:
    fontFamily: 'Archivo Variable'
    fontSize: '1rem'
    lineHeight: 1.5
rounded:
  card: '1rem'
  control: '0.75rem'
  button: '9999px'
---

# Design System: Tribuna — estudio nocturno

## Overview

Un sitio de **un solo fotógrafo** que vende fotos de eventos. El cliente llega desde el link de su
evento (o desde el inicio), encuentra sus fotos y las desbloquea. El mundo visual es un estudio de
noche: negro azulado profundo, luz de neón cian para lo interactivo y lo que importa (precios,
foco, el dato clave), violeta eléctrico para la acción principal. El inicio tiene una escena 3D
(three.js / react-three-fiber) con las tapas de los eventos flotando en un anillo sobre una grilla
de neón.

El diseño anterior ("programa de partido", papel claro) quedó descartado.

## Colors

- Los nombres de los tokens se conservan del sistema anterior (`paper` = fondo, `ink` = texto) pero
  sus valores son oscuros: todos los componentes cambian de tema sin tocar su marcado.
- **Neón** (`neon`, y `ticket` que lo usa): foco, enlaces en hover, precios (etiqueta cian con texto
  `night`), números clave, pestaña activa. Nunca como fondo grande, salvo la etiqueta de precio y el
  recibo de compra.
- **Violeta** (`club`): botón primario con sombra violeta difusa. Texto blanco encima.
- **Verde WhatsApp** (`#25d366`, texto `#0b1f14`): solo el botón flotante de consultas, para que se
  reconozca de un vistazo.
- `bg-aurora`: radiales violeta y cian sobre `paper`, para las cabeceras de página (PageBand,
  AuthShell, la tapa del perfil). `bg-tech-grid`: grilla de 48 px con máscara radial, encima de
  la aurora.

### Named Rules
- Contraste AA en todo el texto; `ink-muted` es el mínimo para texto chico.
- Selección, caret, `accent-color`, foco (outline neón de 2 px) y scrollbar con los colores del tema;
  `color-scheme: dark`.

## Typography

Archivo Variable. La clase `display` es ancha (wdth 118), muy pesada y en mayúsculas: titulares de
página, nombres de evento, títulos de sección. `numeral` para cifras (coins, número de foto, saldo).
El cuerpo es Archivo normal. Nada de texto con gradiente.

## Layout

- Inicio: hero a pantalla casi completa (texto a la izquierda, escena 3D detrás/derecha con un velo
  del color del fondo para el contraste) → grilla de eventos (1/2/3 columnas) → "Cómo comprar" en
  3 pasos unidos por una línea violeta→cian → banda de WhatsApp.
- Evento (`/eventos/:slug`): tapa con la portada del evento de fondo (opacidad 45 %, parallax suave)
  y velo, título, fecha, cantidad de fotos y "¿No encontrás tu foto? Escribinos"; debajo, la
  grilla de fotos con visor.
- Encabezado fijo translúcido (`bg-paper/80` + blur); botón flotante de WhatsApp abajo a la derecha
  en todas las páginas, salvo con el visor de foto abierto.

## Elevation & Depth

Bordes finos `line` en tarjetas y controles; en hover, borde neón y sombra violeta difusa con
desplazamiento. Diálogos en `paper-raised` con fondo desenfocado. Sin vidrio decorativo.

## Shapes

Tarjetas y diálogos `rounded-card` (1 rem), controles `rounded-xl`, botones y pills `rounded-full`.
La etiqueta de precio conserva sus muescas de entrada (ticket-notch).

## Components

- **Buttons**: `primary` violeta, `ink`/`light` claros que pasan a neón en hover, `outline` con borde
  `line` que pasa a neón, `ghost`, `danger`. Todos con `active:scale-[0.97]`.
- **AlbumCard**: portada 4:3, se inclina en 3D hacia el mouse (±7°, con resorte; nada en táctil ni con
  reduced motion), zoom suave de la imagen y flecha en hover.
- **Price Ticket**: etiqueta cian con texto `night`, sin cortes de línea (`whitespace-nowrap`).
- **TransferCheckout**: recibo cian con las coins y el monto, pasos numerados, datos bancarios en
  filas con botón de copiar, código de compra en neón, botón "Avisar por WhatsApp que transferí";
  se actualiza sola cuando el admin aprueba.
- **WhatsAppButton**: pill verde fija; en celular solo el ícono (con etiqueta accesible).

## Motion

motion (`LazyMotion` estricto, `m.*`). Entradas escalonadas con `Reveal` / `StaggerItem`,
inclinación 3D de tarjetas, parallax de la tapa del evento, anillo 3D que gira despacio y se
inclina con el puntero. La escena 3D se carga perezosa (chunk aparte), deja de dibujar fuera de
pantalla y, si no hay WebGL, el hero queda sin escena. Con `prefers-reduced-motion`: sin giro, sin
inclinación, sin parallax ni fundidos.

## Do's and Don'ts

### Do:
- Usar neón para lo interactivo y los precios; violeta para la acción principal.
- Mantener legible el texto sobre la escena 3D y las portadas (velos del color del fondo).

### Don't:
- Texto con gradiente, kickers/eyebrows, vidrio decorativo.
- Animar color en transiciones largas o mover cosas con reduced motion.
- Mostrar opciones de "ser fotógrafo" a los clientes: el sitio tiene un solo fotógrafo.
