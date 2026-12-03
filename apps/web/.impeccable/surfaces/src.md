---
version: 1
slug: 'src'
primary_target: 'src'
related_targets: []
---

# Surface brief: sitio completo (apps/web)

Scope: todas las pantallas de la web. Modo por pantalla: perfil público y visor = Experience;
inicio = Persuade; billetera, panel del fotógrafo, panel de administración (/admin) y auth = Operate. Build code-led (sin generación de imágenes).

Audiencia y tarea: protagonistas de eventos que buscan SU foto y la desbloquean con coins;
fotógrafos de eventos que publican y miran sus ventas. Restricción del cliente: galería limpia,
la foto es la protagonista.

## Direction contract

THESIS: El sitio es el programa impreso de un partido de club: cada fotógrafo es un programa, cada foto un jugador numerado de la formación. Rechaza la galería negra genérica con lightbox y la grilla de tarjetas blancas con sombras.

OWN-WORLD: Papel blanco frío (nunca crema), tinta casi negra azulada, un azul de club saturado que ocupa bandas enteras (portadas, masthead, encabezados de sección), amarillo de entrada solo para precios. Archivo en ancho extra condensado y peso negro para títulos y números enormes; Archivo normal para la interfaz. Filetes gruesos de imprenta, sin sombras ni degradados; esquinas rectas. Precio = entrada troquelada; desbloqueada = sello "TUYA".

STORY: El visitante entiende al instante de quién es el programa y cuántas fotos hay, ve cuáles son gratis, cuánto cuesta cada una y cuáles ya son suyas; abre una, la mira grande y la desbloquea sin perder el lugar.

FIRST VIEWPORT: Perfil: banda azul a todo el ancho con el nombre del fotógrafo en condensada negra gigante sobre/junto a la portada, avatar y "48 fotos"; debajo, la formación de fotos empieza ya en el primer viewport, cada una con Nº grande y su entrada. Acción primaria: tocar una foto → visor oscuro con el número gigante y "Desbloquear por N coins".

FORM: Programa de partido de club, candidato 4 de 7 de la lista propia (1 hoja de contactos, 2 álbum de figuritas, 3 sobre de revelado, 4 programa de partido, 5 camiseta del club, 6 página deportiva tabloide, 7 marcador del estadio). seed:7f761ef14f77528b
Signature interaction: al desbloquear, la entrada se corta por el troquel y cae, y aparece el sello "TUYA". Motion: cortes secos de imprenta, 150–250 ms, respeta prefers-reduced-motion.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Pendientes

- Nombre de la plataforma (provisorio, configurable).
- Sin modo oscuro: el mundo es papel impreso; solo el visor es oscuro.
