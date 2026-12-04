---
name: La Muestra (marca provisoria "Tribuna", configurable con VITE_BRAND_NAME)
description: La web de un fotógrafo de eventos deportivos como una galería de fotografía blanca. Cada evento es una muestra; cada copia cuelga con su cartela y el punto rojo marca las fotos que ya son tuyas.
colors:
  paper: 'oklch(0.966 0.002 250)'
  paper-raised: 'oklch(0.995 0.001 250)'
  paper-sunken: 'oklch(0.928 0.003 250)'
  ink: 'oklch(0.21 0.004 250)'
  ink-soft: 'oklch(0.4 0.004 250)'
  ink-muted: 'oklch(0.5 0.004 250)'
  rule: 'oklch(0.895 0.003 250)'
  line: 'oklch(0.82 0.004 250)'
  club: 'oklch(0.21 0.004 250)'
  club-deep: 'oklch(0.11 0.004 250)'
  club-soft: 'oklch(0.928 0.003 250)'
  club-ink: 'oklch(0.86 0.004 250)'
  neon: 'oklch(0.21 0.004 250)'
  neon-deep: 'oklch(0.11 0.004 250)'
  ticket: 'oklch(0.995 0.001 250)'
  ticket-deep: 'oklch(0.928 0.003 250)'
  night: 'oklch(0.15 0.004 250)'
  night-soft: 'oklch(0.24 0.004 250)'
  sold: 'oklch(0.56 0.21 27)'
  danger: 'oklch(0.49 0.17 35)'
  danger-soft: 'oklch(0.955 0.022 35)'
  ok: 'oklch(0.46 0.1 155)'
  ok-soft: 'oklch(0.955 0.025 155)'
typography:
  display:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: 'clamp(2.6rem, 6vw, 5.25rem)'
    fontWeight: 620
    lineHeight: 1.02
    letterSpacing: '-0.035em'
  headline-page:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: 'clamp(2.25rem, 5.5vw, 4rem)'
    fontWeight: 620
    lineHeight: 1.02
    letterSpacing: '-0.035em'
  headline-feature:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: 'clamp(2rem, 4.2vw, 3.5rem)'
    fontWeight: 620
    lineHeight: 1.02
    letterSpacing: '-0.035em'
  headline-section:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.75rem'
    fontWeight: 620
    lineHeight: 1.02
    letterSpacing: '-0.035em'
  title-panel-lg:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.6rem'
    fontWeight: 620
    lineHeight: 1.02
    letterSpacing: '-0.035em'
  title-brand:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.45rem'
    fontWeight: 620
    lineHeight: 1
    letterSpacing: '-0.035em'
  title-panel:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.35rem'
    fontWeight: 620
    lineHeight: 1.02
    letterSpacing: '-0.035em'
  title-card:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.25rem'
    fontWeight: 620
    lineHeight: 1.02
    letterSpacing: '-0.035em'
  lead:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.125rem'
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1rem'
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '0.95rem'
    fontWeight: 600
    lineHeight: 1
  label:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '0.875rem'
    fontWeight: 600
    lineHeight: 1.43
  caption:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '0.75rem'
    fontWeight: 400
    lineHeight: 1.33
  label-caps:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '0.75rem'
    fontWeight: 650
    letterSpacing: '0.06em'
  numeral:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: 'clamp(3.25rem, 9vw, 5.5rem)'
    fontWeight: 600
    lineHeight: 1
    letterSpacing: '-0.01em'
    fontFeature: "'tnum'"
  numeral-step:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '4.5rem'
    fontWeight: 250
    lineHeight: 1
    fontFeature: "'tnum'"
rounded:
  none: '0px'
  card: '2px'
  dot: '9999px'
spacing:
  gutter-sm: '16px'
  gutter-md: '24px'
  gutter-lg: '40px'
  container: '1400px'
  section: '128px'
  section-lg: '160px'
  band-top: '80px'
  band-bottom: '40px'
components:
  button-primary:
    backgroundColor: '{colors.club}'
    textColor: '{colors.paper-raised}'
    typography: '{typography.button}'
    rounded: '{rounded.none}'
    padding: '0 20px'
    height: '44px'
  button-primary-hover:
    backgroundColor: '{colors.club-deep}'
  button-outline:
    backgroundColor: 'transparent'
    textColor: '{colors.ink}'
    typography: '{typography.button}'
    rounded: '{rounded.none}'
    padding: '0 20px'
    height: '44px'
  button-outline-hover:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.paper-raised}'
  button-ghost:
    backgroundColor: 'transparent'
    textColor: '{colors.ink}'
    rounded: '{rounded.none}'
  button-ghost-hover:
    backgroundColor: '{colors.paper-sunken}'
  button-light:
    backgroundColor: '{colors.paper-raised}'
    textColor: '{colors.ink}'
    rounded: '{rounded.none}'
  button-danger:
    backgroundColor: 'transparent'
    textColor: '{colors.danger}'
    rounded: '{rounded.none}'
  button-sm:
    padding: '0 14px'
    height: '36px'
  button-lg:
    padding: '0 28px'
    height: '56px'
  input:
    backgroundColor: '{colors.paper-raised}'
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    rounded: '{rounded.none}'
    padding: '0 14px'
    height: '44px'
  cartela-price:
    backgroundColor: '{colors.ticket}'
    textColor: '{colors.night}'
    typography: '{typography.label}'
    rounded: '{rounded.none}'
    padding: '0 10px'
    height: '32px'
  cartela-sold-dot:
    backgroundColor: '{colors.sold}'
    rounded: '{rounded.dot}'
    size: '10px'
  print-frame:
    backgroundColor: '{colors.paper-raised}'
    rounded: '{rounded.none}'
    padding: 'clamp(0.6rem, 1.6vw, 1.1rem)'
  dialog:
    backgroundColor: '{colors.paper-raised}'
    textColor: '{colors.ink}'
    rounded: '{rounded.card}'
  masthead:
    backgroundColor: '{colors.paper}'
    height: '64px'
  footer:
    backgroundColor: '{colors.paper-sunken}'
    textColor: '{colors.ink}'
---

# Design System: La Muestra

## Overview

**Creative North Star: "La muestra en galería blanca"**

Cada evento es una muestra de fotografía. La web es la galería: pared blanca fría, piso de cemento claro, tinta grafito. Las fotos cuelgan como copias con un marco blanco fino (paspartú) y una sombra suave de luz de riel; al lado de cada una va su cartela impresa (evento, fecha, precio). El inicio es un corredor 3D que se recorre caminando con el scroll; entrar a un evento es entrar a su sala.

La densidad es la de una sala bien colgada: mucho aire entre copias (secciones separadas por 8–10 rem), filetes grises de 1 px, esquinas rectas, texto chico y preciso en las cartelas. La tipografía es una sola familia (Archivo) en caja normal: titulares semipesados (620) y apretados (-0.035em), como el vinilo de sala; cifras con dígitos tabulares. Hay un único rojo y significa una sola cosa: el punto de "vendida", que en esta galería quiere decir "ya la tenés".

Rechazos confirmados: la tienda de fotógrafo con foto a sangre y fila de tarjetas, y el estudio oscuro con neón (el sistema anterior, descartado). El oscuro queda solo para el visor de fotos (la sala oscura de proyección).

**Key Characteristics:**

- Pared blanca fría (hue 250, croma casi nulo; nunca crema) y tinta grafito.
- Copias enmarcadas en blanco puro con sombra de riel suave y difusa, nunca dura.
- Cartelas: rectángulos blancos con filete de 1 px, texto semibold chico y numerales tabulares.
- Un solo rojo (`sold`), solo como punto de "vendida / ya la tenés".
- Botones rectangulares grafito con texto blanco; secundarios con filete fino.
- Archivo en caja normal, 620, tracking negativo; nada de mayúsculas gigantes.
- Movimiento exponencial suave (ease-out-expo), copias que se descubren con clip-path y caminata 3D por la sala con el scroll.

## Colors

Una paleta casi acromática y fría (toda en hue 250, croma ≤ 0.004) con un único acento cromático, el rojo de vendida.

### Primary

- **Grafito de sala** (`club` = `ink`): botón principal, buscador, barra de progreso del scroll, botón flotante de consultas, selección de texto, caret, `accent-color` y anillo de foco. Es la "acción" de la galería: el vinilo oscuro sobre la pared. `club-deep` (grafito casi negro) es su hover.

### Secondary

- **Rojo de vendida** (`sold`): el punto redondo de la cartela "Tuya" (y su animación `stamp-in`). Ocupa una fracción mínima de la pantalla; su rareza es lo que lo hace legible.

### Neutral

- **Pared** (`paper`): fondo de todo el sitio y del encabezado (al 92 % con blur).
- **Copia / cartela** (`paper-raised`, alias `ticket`): blanco puro de los marcos, cartelas, campos, diálogos y la cartela en foco del inicio.
- **Cemento** (`paper-sunken`, alias `club-soft`, `ticket-deep`): el pie, hovers de botones fantasma, fondo de imágenes mientras cargan, campos deshabilitados, avisos informativos.
- **Tinta grafito** (`ink`): todo el texto principal. **Tinta suave** (`ink-soft`): bajadas y metadatos. **Tinta apagada** (`ink-muted`): el mínimo para texto chico (AA sobre pared y cemento), placeholders y numerales de paso.
- **Filete de sala** (`rule`): separadores de cabeceras y encabezado. **Filete de marco** (`line`): bordes de cartelas, campos, copias de la grilla y encabezados de sección.
- **Sala oscura** (`night`, `night-soft`): el visor de fotos, el fondo del diálogo (`night` al 55 %), el texto de las cartelas y las cartelas sobre el visor. Texto `paper` encima.
- **Estados** (`danger`/`danger-soft`, terracota de hue 35; `ok`/`ok-soft`, verde): solo errores y confirmaciones de formularios y avisos.

Los nombres `club`, `neon` y `ticket` son alias heredados del sistema anterior que se conservan para no romper el marcado; sus valores son los de la galería (club y neon = grafito, ticket = blanco de cartela). En código nuevo, preferir `ink`, `paper-raised` y `paper-sunken`.

### Named Rules

**The One Red Rule.** El rojo `sold` aparece solo como el punto de "vendida" en una cartela, y siempre significa "ya la tenés". No se usa para errores, alertas, hovers, precios ni decoración.

**The Cold Wall Rule.** La pared es blanca fría con croma casi nulo; ningún fondo se entibia hacia crema o beige.

**The Light Pool Rule.** `bg-wall` (cono de luz blanca desde arriba sobre la pared) es la luz de sala de las cabeceras de página; nunca va detrás de texto chico sin contraste.

## Typography

**Display Font:** Archivo Variable (con ui-sans-serif, system-ui, sans-serif)
**Body Font:** Archivo Variable
**Label/Mono Font:** la misma Archivo, con `tabular-nums` para cifras

**Character:** Una sola familia grotesca, en caja normal. Los titulares son el vinilo de sala: semipesados, apretados y sin gritar; el cuerpo es Archivo regular, legible y sobrio.

### Hierarchy

- **Display** (620, `clamp(2.6rem, 6vw, 5.25rem)`, 1.02, -0.035em): el titular del inicio ("Cada evento, una muestra."). Uno por sitio.
- **Headline de página** (620, `clamp(2.25rem, 5.5vw, 4rem)`, 1.02): el título de sala de cada página en `PageBand` (Mi cuenta, perfil). Variantes de la misma familia: `clamp(2.25rem, 5vw, 3.75rem)` en ingreso, 404 y error; `clamp(2.4rem, 5.6vw, 4.25rem)` en la sala del evento; `clamp(2.25rem, 5vw, 3.25rem)` en el comprobante.
- **Headline destacado** (620, `clamp(2rem, 4.2vw, 3.5rem)`, 1.02): el titular de la sección de cobertura del inicio.
- **Headline de sección** (620, 1.75rem en celular, 2.25rem desde `sm`, 1.02): `SectionHeading` ("Eventos", "Cómo comprar"), con filete `line` debajo.
- **Título de diálogo** (620, 1.5rem / 1.875rem desde `sm`): encabezado de `Dialog`.
- **Título de panel** (620, 1.35rem, 1.02): encabezados de bloque en los paneles del fotógrafo y de administración. En el panel de eventos del fotógrafo, 1.6rem. Título de deportes del inicio, 1.5rem.
- **Marca** (620, 1.45rem, 1): el nombre en el encabezado (se achica al 78 % al bajar; "fotografía" se oculta en celular); en el pie, 1.875rem.
- **Título de copia** (620, 1.25rem; la copia destacada `clamp(1.6rem, 2.6vw, 2.4rem)`): el nombre del evento en la cartela de `AlbumCard`.
- **Lead** (400, 1.125rem, 1.625): bajadas del inicio, máximo 30–36rem de ancho.
- **Body** (400, 1rem, 1.5): lectura e interfaz.
- **Botón** (600, 0.95rem en tamaño `md`; 0.875rem en `sm`, 1rem en `lg`).
- **Label** (600, 0.875rem): etiquetas de campo, navegación, cartelas `md`, metadatos.
- **Caption** (400, 0.75rem): contadores, "Foto ilustrativa", números de copia, cartelas `sm`.
- **Label caps** (650, 0.75rem, 0.06em, mayúsculas): solo encabezados de columna de tabla y etiquetas de filas de datos (`dt`).
- **Numeral** (600, tabular, -0.01em, 1): saldo `clamp(3.25rem, 9vw, 5.5rem)`, total del comprobante `clamp(3rem, 9vw, 4.25rem)`, cifras de panel 2.25–3rem, 404 `clamp(3rem, 9vw, 6rem)`. Los pasos de "Cómo comprar" van en 4.5rem, peso 250, `ink-muted`.

### Named Rules

**The Sentence-Case Vinyl Rule.** Los titulares van en caja normal, peso 620 y tracking -0.035em, con `text-wrap: balance`. Nada de titulares en mayúsculas, anchos expandidos ni pesos 800+.

**The Tabular Figure Rule.** Toda cifra que se compara o se cuenta (precios, totales, Nº de copia, "01 / 06") lleva `tabular-nums`.

## Layout

Contenedor único de 1400 px de ancho máximo con márgenes de 16 / 24 / 40 px (base / `sm` / `lg`). Las páginas abren con `PageBand`: la pared iluminada (`bg-wall`), título de sala abajo a la izquierda y acciones a la derecha, 56–80 px arriba y 40 px abajo, filete `rule` al pie. Las secciones del inicio se separan por 8 rem (10 rem desde `sm`); el pie arranca 7 rem después del contenido.

El inicio: la primera pantalla queda fija (`sticky` bajo el encabezado: 104 px en celular y 64 px desde `md`; alto `100svh` menos el encabezado, mínimo 34 rem) mientras la cámara camina; la sección mide `100svh + (copias - 1) × 38svh`. Texto y buscador a la izquierda (máximo 34 rem) sobre un velo de pared (vertical en celular, horizontal desde `lg`); abajo, la indicación de recorrido y la cartela de la copia en foco. Después: "Eventos" con el más nuevo colgado más grande (1.7fr / 1fr) y, en la columna angosta, el texto de sala y el segundo evento; el resto en 1 / 2 / 3 columnas con gaps amplios (40 px horizontal, 64 px vertical); "Cobertura" en dos columnas con una copia 4:5; el pasillo de deportes que se desliza en horizontal con el scroll; "Cómo comprar" en tres columnas.

Encabezado fijo de 64 px (`paper` al 92 % con blur leve, filete `rule`; en celular suma una segunda fila de 40 px con las anclas), con la barra de progreso de scroll grafito de 3 px en su borde inferior. `scroll-padding-top: 5rem` para que el encabezado no tape anclas ni foco.

### Named Rules

**The Calendar Is Depth Rule.** Lo más nuevo cuelga primero y más grande; el resto, en grilla pareja detrás.

## Elevation & Depth

Híbrido: la pared es plana y los filetes de 1 px organizan, pero las copias y las cartelas flotantes se separan de la pared con sombras suaves, difusas y con desplazamiento vertical negativo (la luz del riel viene de arriba). Nunca sombras duras ni con desplazamiento lateral. El hover levanta la copia 4 px y alarga su sombra.

### Shadow Vocabulary

- **Cartela** (`box-shadow: 0 1px 2px oklch(0 0 0 / 0.06)`): la cartela de precio apenas despegada.
- **Botón principal** (`box-shadow: 0 6px 16px -10px oklch(0 0 0 / 0.55)`; hover `0 10px 22px -12px oklch(0 0 0 / 0.6)`).
- **Copia colgada** (`box-shadow: 0 14px 30px -22px oklch(0 0 0 / 0.55)`): marcos de `AlbumCard`, copias de stock y la cartela en foco.
- **Copia levantada** (`box-shadow: 0 26px 44px -24px oklch(0 0 0 / 0.55)`): hover de copias.
- **Diálogo** (`box-shadow: 0 24px 60px -20px oklch(0 0 0 / 0.35)`): sobre un fondo `night` al 55 %.
- **Halo de campo** (`box-shadow: 0 0 0 3px oklch(0.21 0.006 95 / 0.1)`): foco de campos (estado, no elevación).

### Named Rules

**The Rail Light Rule.** Las sombras caen hacia abajo y se desvanecen (desplazamiento Y positivo, spread negativo, opacidad ≤ 0.6). Una sombra que se ve como borde es un error.

## Shapes

Esquinas rectas: botones, campos, cartelas, marcos y avisos a 0 px; diálogos a 2 px (`rounded-card`, apenas suavizado para el ojo). La única forma redonda es el punto rojo de vendida (círculo completo). Los marcos de copia son paspartú blanco (6–18 px según tamaño) con un filete `line` de 1 px alrededor; las fotos dentro, a sangre del paspartú, en 3:2 (grilla y copia destacada) o 4:3.

## Components

### Buttons

Rectángulos firmes, como el vinilo de sala.

- **Shape:** esquinas rectas (0 px).
- **Primary:** grafito con texto blanco (`club` / `paper-raised`), 600, sombra de botón; tamaños 36 / 44 / 56 px de alto con 14 / 20 / 28 px de relleno horizontal.
- **Hover / Focus:** pasa a `club-deep`; `active` baja 1 px. Transiciones de 200 ms con ease-out-expo. Foco: outline grafito de 2 px a 2 px de distancia.
- **Ink:** igual que primary sin sombra (el "Crear cuenta" del encabezado).
- **Outline:** filete `ink` al 70 %; en hover se rellena de grafito con texto blanco.
- **Ghost:** solo texto; hover con fondo cemento.
- **Light:** blanco sobre fondos oscuros; hover cemento.
- **Danger:** filete y texto `danger`; hover relleno `danger`.
- Deshabilitado: opacidad 45 %.

### Cartelas (precio y estado)

El papelito impreso al lado de cada copia.

- **Style:** blanco (`ticket`) con filete `line` de 1 px, texto `night` semibold, `tabular-nums`, sin cortes de línea. Alturas 24 / 32 / 44 px.
- **Estados:** precio ("$ 1.500"); "Gratis" y "Tu foto" en `ink-soft` sin punto; "Tuya" con el punto rojo `sold` (8 / 10 / 14 px) delante. Sobre el visor oscuro, `night` al 60 % con filete `paper` al 40 %.
- **Motion:** al desbloquear, la cartela de precio se levanta y se va (`stub-tear`, 360 ms) y el punto rojo se pega (`stamp-in`, 420 ms, escala 0 → 1.35 → 1).

### Cards / Containers (copias enmarcadas)

- **Corner Style:** rectas.
- **Background:** marco `paper-raised` con filete `line` y foto sobre `paper-sunken` mientras carga.
- **Shadow Strategy:** copia colgada; en hover, copia levantada, -4 px, y la foto hace zoom 3 % en 700–900 ms.
- **Internal Padding:** `clamp(0.6rem, 1.6vw, 1.1rem)` en eventos, 6–10 px en la grilla de fotos.
- **Cartela debajo:** título (título de copia), fecha y cantidad de fotos en `ink-soft`, flecha que se corre 4 px en hover; el título se subraya en hover.

### Inputs / Fields

- **Style:** blanco (`paper-raised`), filete `line` de 1 px, esquinas rectas, 44 px de alto, 14 px de relleno; etiqueta arriba en label (0.875rem, 600).
- **Focus:** el filete pasa a `ink` y aparece el halo de campo.
- **Error / Disabled:** filete `danger` y mensaje `danger` debajo; deshabilitado en cemento con texto `ink-muted`.
- **Segmented:** opciones unidas por filetes; la elegida se rellena de grafito con texto blanco.
- **Buscador del inicio:** 56 px, filete `ink`, sombra suave, botón "Buscar" grafito pegado a la derecha; los resultados caen debajo en una caja blanca con el mismo filete.

### Navigation

- **Encabezado:** marca a la izquierda (título de marca + "fotografía" en 0.875rem `ink-muted`), anclas en label `ink-soft` que pasan a `ink` subrayadas (desplazamiento 6 px), y a la derecha "Ingresar" (ghost) y "Crear cuenta" (ink) o el saldo como cartela y el menú de usuario. En celular, las anclas pasan a una segunda fila de 40 px con desplazamiento horizontal, separada por un filete `rule`.
- **Pie:** cemento (`paper-sunken`) con filete `line` arriba, marca en 1.875rem, texto `ink-soft`, enlaces subrayados en hover.
- **Consultas por WhatsApp:** botón flotante grafito (`club`, 48 px de alto, texto blanco 0.875rem, sombra de botón), abajo a la derecha; la palabra "Consultas" se ve desde `lg`. No aparece con el visor abierto.

### Dialog

Panel blanco de 2 px de radio con filete `line`, sombra de diálogo y fondo `night` al 55 %; encabezado fijo con filete `rule`, título en display y botón de cerrar cuadrado de 40 px. Entra con `toast-in` (220 ms, sube 12 px).

### Caminata por la galería (componente firma)

Escena WebGL (three.js) del inicio: un corredor de pared `#e6e8eb`, piso de cemento `#c9ccd0`, techo `#f2f3f5` y un riel grafito `#2a2c2f`, con niebla del color de la pared. Las copias cuelgan en la pared derecha cada 3.1 m con marco `#fbfbfa`, sombra desenfocada y un charco de luz del riel; la cartela impresa (Archivo 600 / 500 sobre blanco) cuelga a la derecha. La cámara avanza con el scroll (amortiguada, nunca salta) y sigue apenas al puntero; la copia en foco se ilumina (la foto pasa de 48 % a 100 % de brillo y la luz del riel de 5 % a 100 %: las demás quedan en penumbra) y su cartela HTML accesible aparece abajo a la derecha con "01 / 06". Clic en una copia abre su evento. Se carga perezosa; sin WebGL queda la pared lisa; fuera de pantalla deja de dibujar; con reduced motion la cámara queda quieta y la sección no se alarga.

### Revelados (motion)

Todo entra decelerando con ease-out-expo (`cubic-bezier(0.16, 1, 0.3, 1)`), sin rebote, solo `transform`, `opacity` y `clip-path`. Duraciones 200 / 320 / 480 / 600 ms; escalonados de 50–80 ms con tope de 300 ms.

- **Reveal:** sube 24 px y se funde (480 ms) la primera vez que entra en pantalla.
- **StaggerItem:** sube 16 px (320 ms), escalonado por columna.
- **Uncover:** la copia se descubre con `clip-path` de arriba hacia abajo o de abajo hacia arriba (840 ms), dejando margen para la sombra; al terminar se quita el recorte.
- **Pasillo de deportes:** fila de copias que se desliza en horizontal (de 4 % a -30 %) con el scroll.
- Con `prefers-reduced-motion`: las entradas aparecen en su lugar, sin desplazamientos ni transiciones.

## Do's and Don'ts

### Do:

- **Do** colgar cada foto como copia: marco blanco `paper-raised`, filete `line` de 1 px y sombra de copia colgada (`0 14px 30px -22px oklch(0 0 0 / 0.55)`).
- **Do** acompañar cada copia con su cartela: título, datos y su marca de acceso (gratis, precio, "Tuya" con punto rojo).
- **Do** usar grafito (`club`/`ink`) para la acción principal, en rectángulos de esquinas rectas.
- **Do** escribir los titulares en caja normal, 620, -0.035em, y las cifras con `tabular-nums`.
- **Do** abrir cada página con `PageBand` sobre la pared iluminada (`bg-wall`).
- **Do** animar entradas con ease-out-expo y revelar copias con `Uncover`; respetar reduced motion.

### Don't:

- **Don't** usar el rojo `sold` para algo que no sea el punto de "ya la tenés".
- **Don't** entibiar la pared hacia crema o beige, ni volver al negro con neón del sistema anterior; lo oscuro es solo el visor.
- **Don't** redondear botones, campos, cartelas ni marcos; el único círculo es el punto de vendida.
- **Don't** usar sombras duras, con desplazamiento lateral o que se lean como borde.
- **Don't** poner titulares en mayúsculas ni rótulos chicos en mayúsculas espaciadas encima de títulos o cifras (kickers / eyebrows); `label-caps` queda para encabezados de tabla y etiquetas de filas de datos.
- **Don't** mostrar la foto a sangre en el inicio ni filas de tarjetas de tienda: las fotos cuelgan en la pared.
