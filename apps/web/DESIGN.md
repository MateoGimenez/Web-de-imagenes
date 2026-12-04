---
name: Tribuna (nombre provisorio, configurable con VITE_BRAND_NAME)
description: Fotos de eventos deportivos que se miran gratis y se desbloquean con coins, presentadas como el programa impreso de un partido.
colors:
  paper: 'oklch(0.972 0.004 250)'
  paper-sunken: 'oklch(0.935 0.007 250)'
  ink: 'oklch(0.2 0.03 262)'
  ink-soft: 'oklch(0.4 0.025 262)'
  ink-muted: 'oklch(0.5 0.02 262)'
  rule: 'oklch(0.86 0.01 262)'
  club: 'oklch(0.45 0.21 266)'
  club-deep: 'oklch(0.36 0.18 266)'
  club-soft: 'oklch(0.9 0.05 266)'
  club-ink: 'oklch(0.88 0.06 266)'
  ticket: 'oklch(0.89 0.16 96)'
  ticket-deep: 'oklch(0.8 0.16 90)'
  night: 'oklch(0.17 0.02 262)'
  night-soft: 'oklch(0.26 0.02 262)'
  danger: 'oklch(0.5 0.19 27)'
  danger-soft: 'oklch(0.95 0.03 27)'
  ok: 'oklch(0.47 0.12 155)'
  ok-soft: 'oklch(0.95 0.04 155)'
typography:
  display:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: 'clamp(3rem, 10vw, 6rem)'
    fontWeight: 860
    lineHeight: 0.88
    letterSpacing: '-0.01em'
    fontVariation: "'wdth' 62"
  headline:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '2.25rem'
    fontWeight: 860
    lineHeight: 0.88
    fontVariation: "'wdth' 62"
  numeral:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '3rem'
    fontWeight: 800
    lineHeight: 1
    fontFeature: "'tnum'"
    fontVariation: "'wdth' 68"
  title:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.25rem'
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1rem'
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 600
    lineHeight: 1.4
rounded:
  none: '0px'
spacing:
  container-x-sm: '16px'
  container-x-md: '24px'
  container-x-lg: '40px'
  container-max: '1400px'
components:
  button-primary:
    backgroundColor: '{colors.club}'
    textColor: '#ffffff'
    rounded: '{rounded.none}'
    padding: '0 20px'
    height: '44px'
  button-primary-hover:
    backgroundColor: '{colors.club-deep}'
  button-ink:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.paper}'
    rounded: '{rounded.none}'
    height: '44px'
  button-light:
    backgroundColor: '{colors.paper}'
    textColor: '{colors.ink}'
    rounded: '{rounded.none}'
    height: '44px'
  button-light-hover:
    backgroundColor: '{colors.ticket}'
  button-outline:
    backgroundColor: 'transparent'
    textColor: '{colors.ink}'
    rounded: '{rounded.none}'
    height: '44px'
  input:
    backgroundColor: '#ffffff'
    textColor: '{colors.ink}'
    rounded: '{rounded.none}'
    padding: '0 12px'
    height: '44px'
  price-ticket:
    backgroundColor: '{colors.ticket}'
    textColor: '{colors.ink}'
    typography: '{typography.numeral}'
    rounded: '{rounded.none}'
    height: '32px'
  page-band:
    backgroundColor: '{colors.club}'
    textColor: '#ffffff'
    typography: '{typography.display}'
---

# Design System: Tribuna

## Overview

**Creative North Star: "El programa de partido"**

El sitio es el programa impreso que se reparte en un partido de club. Cada fotógrafo es un programa, cada foto es un jugador numerado de la formación (Nº 07), el precio es una entrada troquelada y una foto desbloqueada lleva el sello "TUYA". La foto es la protagonista: todo lo demás es papel, tinta y un azul de club que ocupa bandas enteras.

La densidad es la de una hoja impresa: filetes gruesos de imprenta separan secciones, las esquinas son rectas y no hay sombras ni degradados. Los títulos y los números van en Archivo extra condensada y casi negra, enormes; la interfaz usa la misma Archivo en ancho normal. Se rechaza explícitamente la galería negra genérica con lightbox y la grilla de tarjetas blancas con sombras.

Solo modo claro: el mundo es papel impreso. La única superficie oscura es el visor de fotos, para que la foto se vea como en una pantalla de estadio.

**Key Characteristics:**

- Papel blanco frío (nunca crema) y tinta azulada.
- Azul de club en bandas a todo el ancho: encabezados de página, portada del perfil, hero.
- Amarillo de entrada reservado para precios en coins.
- Títulos y numerales condensados al 62–68 % de ancho, peso 800–860.
- Filetes de 2–3 px en tinta; esquinas rectas; cero sombras de profundidad.
- Interacción firma: la entrada se corta por el troquel, cae, y aparece el sello "TUYA".

## Colors

Paleta de imprenta de club: papel frío, tinta azulada, un azul saturado de club y un amarillo de entrada.

### Primary

- **Azul de club** (club): bandas de página, portada del perfil, botón primario, foco del teclado, numerales de pasos.
- **Azul de club profundo** (club-deep): hover del primario, interior de recuadros sobre la banda azul.
- **Azul lavado** (club-soft): fondo de arrastre activo, halo de foco de los campos.
- **Tinta sobre azul** (club-ink): texto secundario sobre la banda azul (contraste AA).

### Secondary

- **Amarillo de entrada** (ticket): solo precios (entrada troquelada, paquetes de coins, chip de saldo) y la selección de texto. Hover del botón claro.
- **Amarillo tostado** (ticket-deep): borde del paquete recomendado.

### Neutral

- **Papel frío** (paper): fondo de toda la web.
- **Papel hundido** (paper-sunken): esqueletos de carga, hover de botones fantasma, fondos de miniaturas.
- **Tinta** (ink): texto, filetes gruesos, botón de tinta.
- **Tinta suave / apagada** (ink-soft, ink-muted): texto secundario y placeholders.
- **Filete fino** (rule): separadores entre filas de planilla.
- **Noche** (night, night-soft): solo el visor de fotos.
- **Estados** (danger, ok y sus versiones soft): errores, montos negativos, estado "Publicada", montos acreditados.

### Named Rules

**The Ticket-Only Yellow Rule.** El amarillo significa "esto cuesta coins". No se usa para decorar, resaltar ni avisar.

**The Full-Band Blue Rule.** El azul de club ocupa bandas a todo el ancho o rellenos sólidos de botón; nunca un filete lateral de color ni un acento suelto.

## Typography

**Display Font:** Archivo Variable (ejes wght y wdth, autoalojada con @fontsource), con ui-sans-serif de respaldo.
**Body Font:** Archivo Variable en ancho normal.

**Character:** Una sola familia en dos anchos: la condensada negra grita como un programa de partido; la normal se lee tranquila en formularios y textos.

### Hierarchy

- **Display** (860, ancho 62 %, clamp 3–6 rem, interlínea 0.88, mayúsculas): nombre del fotógrafo, título de página en la banda azul, hero del inicio.
- **Headline** (860, ancho 62 %, 1.9–2.25 rem, mayúsculas): encabezados de sección con filete de 3 px debajo ("Fotos", "Cómo funciona").
- **Numeral** (800, ancho 68 %, dígitos tabulares): Nº de foto, precios, saldo, cifras de ventas.
- **Title** (700, 1.25 rem): títulos de bloque dentro de una página ("Subir una foto", pasos).
- **Body** (400, 1 rem, 1.5): textos; descripciones a máx. ~65 caracteres.
- **Label** (600, 0.875 rem): etiquetas de campos, metadatos.

### Named Rules

**The No-Kicker Rule.** Ningún rótulo chico en mayúsculas espaciadas va encima de un título o de una cifra. El título habla solo; una cifra lleva su etiqueta en la misma línea y en minúsculas ("Tu saldo 20 COINS"). Las mayúsculas chicas quedan solo para encabezados de tabla.

**The Big Number Rule.** Si es un número que importa (Nº de foto, precio, saldo), va en numeral condensado y grande; el "Nº" va chico y arriba, como en un programa.

## Layout

Contenedor centrado de hasta 1400 px con márgenes laterales de 16 / 24 / 40 px (celular / tablet / escritorio). Las bandas azules ocupan todo el ancho y el contenido interno respeta el contenedor. La galería es una formación de 2 / 3 / 4 columnas con fotos 3:2; debajo de cada foto, el Nº grande y su marca de acceso sobre un filete de 2 px. Las planillas (ventas, movimientos, fotos del panel) son filas con filetes, no tarjetas; en celular las acciones de cada fila pasan a una grilla de 4 columnas. Ritmo vertical amplio entre secciones (64–80 px) y compacto dentro de cada planilla.

## Elevation & Depth

Plano por completo: no hay sombras de profundidad. La jerarquía sale del color de banda (azul sobre papel), del grosor de los filetes (1, 2 y 3 px) y del tamaño tipográfico. Las capas superiores (diálogos, menú, toasts) se separan del fondo con un borde de tinta de 2 px y, en los modales, un velo de tinta sobre la página. La única "sombra" del sistema es el halo de foco de 3 px de los campos, que es un estado, no una elevación.

### Named Rules

**The Printed-Flat Rule.** Si algo necesita destacarse, se le da una banda, un filete más grueso o un número más grande; nunca una sombra.

## Shapes

Esquinas rectas en todo (0 px): botones, campos, diálogos, fotos, chips. Dos siluetas propias: la **entrada troquelada** (rectángulo amarillo con dos medias lunas recortadas a los costados mediante una máscara) y el **sello** (rectángulo con borde de 2 px, girado −4°). Las fotos se recortan a 3:2 en la grilla y se muestran completas (object-contain) en el visor.

## Components

### Buttons

- **Shape:** rectos (0 px), alturas fijas de 36 / 44 / 56 px.
- **Primary:** relleno azul de club, texto blanco, semibold; hover a azul profundo.
- **Ink:** relleno de tinta, texto papel; para acciones fuertes sobre papel (Comprar paquete).
- **Light:** relleno papel sobre bandas azules o el visor; hover amarillo de entrada.
- **Outline / Ghost / Danger:** borde de tinta de 2 px que se rellena al pasar; fantasma con fondo hundido al pasar; peligro con borde rojo.
- **Hover / Focus:** transición de 150 ms en color; al presionar baja 1 px; foco con contorno azul de 3 px separado 2 px. Con carga muestran un spinner y quedan deshabilitados.

### Cards / Containers

- No hay tarjetas con sombra. Los contenedores son **bandas** (azul a todo el ancho) o **planillas** (filas separadas por filetes, con un filete de tinta de 3 px arriba).
- Diálogos: `<dialog>` nativo, encabezado en banda azul con el título en display y cuerpo en papel; borde de tinta.
- Planillas de administración: misma fila con filete; el estado va en un chip recto de color suave (verde publicada/acreditada, rojo retirada/devuelta, azul lavado pendiente/abierta). Toda acción del equipo que cambia algo (retirar, suspender, ajustar coins) se confirma en un diálogo con motivo obligatorio, que queda en el registro. Los avisos que piden atención son una franja con filetes rojos arriba y abajo, nunca un filete lateral.

### Inputs / Fields

- **Style:** fondo blanco, borde de tinta de 2 px, esquinas rectas, 44 px de alto; etiqueta arriba en semibold.
- **Focus:** borde azul de club + halo azul lavado de 3 px.
- **Error / Disabled:** borde rojo y mensaje debajo enlazado por aria-describedby; deshabilitado con fondo hundido.

### Navigation

- Encabezado fijo en papel con un filete de tinta de 3 px abajo; la marca en display. A la derecha: chip de saldo con forma de entrada (lleva a la billetera) y menú de usuario desplegable con borde de tinta. Las pestañas del panel son texto semibold con subrayado azul de 3 px en la activa; cuando no entran (administración en celular) se desplazan de costado y la activa se trae a la vista. Un contador de pendientes va pegado a la pestaña como chip rojo recto.

### Price Ticket (firma)

Entrada amarilla troquelada con el precio en numeral ("25 COINS"). Al desbloquear, la entrada se inclina, cae y se desvanece (520 ms) mientras el sello "TUYA" entra girando (260 ms). Respeta prefers-reduced-motion.

### Photo Viewer

Pantalla completa sobre noche: Nº gigante "de 14" arriba a la izquierda, la foto centrada y completa, flechas laterales, y un pie con la marca de acceso, una línea de ayuda y la acción ("Desbloquear" o "Abrir original"). Teclado (flechas, Esc) y deslizamiento en celular.

## Motion

Cortes secos de imprenta: todo entra decelerando (`cubic-bezier(0.16, 1, 0.3, 1)`), nunca rebota, y solo se animan `transform` y `opacity`. Variantes, duraciones y easings viven en `src/lib/motion.ts`; los componentes reutilizables, en `src/components/motion/` (`Reveal`, `StaggerList`/`StaggerItem`, `CountUp`, `ScrollProgress`). Biblioteca: `motion` (Framer Motion).

- **Momento focal:** el titular de cada tapa (hero del inicio, nombre del fotógrafo) se pinta de entrada, quieto: es el elemento más grande de la carga y animarlo retrasaba el LCP. El movimiento lo llevan el texto, los botones y la planilla del inicio, que marca sus tres filas en escalón como un marcador. Con reduced motion todo aparece directo en su lugar, sin fundidos.
- **Encabezado:** entra deslizándose al cargar; al bajar más de 24 px la marca se achica al 78 % (transform, sin cambiar el alto). El progreso de lectura es un filete azul de 3 px que se completa sobre el filete de tinta del encabezado.
- **Scroll:** secciones y listas aparecen una sola vez al entrar en pantalla; las fotos de la formación se escalonan dentro de su fila (tope de 300 ms acumulados). La portada del fotógrafo tiene un parallax sutil (18 %).
- **Cifras:** saldo, ventas y cantidad de fotos cuentan hasta su valor como un marcador; el lector de pantalla recibe solo el valor final.
- **Rutas:** cada pantalla entra con un fundido corto (320 ms), sin animación de salida.
- **Duraciones:** 200 / 320 / 480 / 600 ms. Feedback de toque: 150–200 ms.
- **Reduced motion:** `<MotionConfig reducedMotion="user">` quita los desplazamientos y deja los fundidos; el parallax y la cuenta de cifras se desactivan; las animaciones CSS duran 1 ms.

## Do's and Don'ts

### Do:

- **Do** poner los títulos de página en una banda azul a todo el ancho con el título en display.
- **Do** numerar las fotos con el Nº grande condensado y mostrar siempre su marca de acceso (gratis, entrada con precio, sello TUYA).
- **Do** separar con filetes de tinta de 2–3 px en lugar de cajas con sombra.
- **Do** usar íconos de lucide-react con el mismo trazo, siempre con texto o etiqueta accesible.
- **Do** mantener la foto completa y sin recortar en el visor.

### Don't:

- **Don't** usar el amarillo de entrada fuera de los precios.
- **Don't** poner rótulos chicos en mayúsculas encima de títulos o cifras.
- **Don't** usar sombras, degradados, vidrio o desenfoque decorativo.
- **Don't** redondear esquinas.
- **Don't** usar fondos crema: el papel es blanco frío.
- **Don't** agregar modo oscuro a las páginas de papel; lo oscuro es solo el visor.
