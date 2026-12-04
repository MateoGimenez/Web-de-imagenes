---
version: 1
slug: 'src'
primary_target: 'src'
related_targets: []
---

# Surface brief: sitio completo (apps/web)

Scope: todas las pantallas de la web de UN fotógrafo de eventos deportivos (fútbol, hockey, rugby, básquet, running, vóley) que vende sus fotos por evento y ofrece cobertura de partidos y eventos. Modo por pantalla: inicio = Persuade; evento y visor = Experience; billetera, transferencia, cuenta, auth, panel del fotógrafo y admin = Operate. Build code-led (sin generación de imágenes). Fondo claro pedido por el usuario. Fotos de stock provisorias (Unsplash/Pexels) hasta tener fotos reales.

Audiencia y tarea: jugadores y familias que buscan SU foto del evento y la desbloquean con coins cargadas por transferencia; clubes y organizadores que quieren contratar la cobertura (WhatsApp).

## Direction contract

THESIS: Cada evento es una muestra de fotografía en una galería blanca: se recorre caminando con el scroll, cada copia cuelga con su cartela (evento, precio) y el punto rojo de "vendida" marca las fotos que ya son tuyas. Rechaza la tienda de fotógrafo con foto a sangre + fila de tarjetas, y el estudio oscuro con neón.

OWN-WORLD: Pared blanca fría (nunca crema), piso de cemento gris claro, tinta grafito; copias con marco blanco fino y sombra suave de luz de riel; cartelas impresas en texto chico y numerales tabulares; un único rojo, el punto de vendida (= ya la tenés). Botones rectangulares grafito con texto blanco, filetes grises de 1px, esquinas rectas. Archivo en caja normal (sin mayúsculas gigantes), titulares 600 con tracking negativo.

STORY: Entendés en segundos que es la galería de un fotógrafo con las fotos de tus eventos; encontrás tu evento (buscador o caminando la galería), entrás a su sala, ves cada foto con su cartela (gratis / N coins / punto rojo) y desbloqueás la tuya. Si organizás un evento, lo contratás por WhatsApp.

FIRST VIEWPORT: Inicio: columna izquierda (~40%) con titular "Cada evento, una muestra.", bajada y buscador de eventos funcional (campo + botón grafito). Detrás y a la derecha, escena WebGL: corredor de galería blanca en perspectiva con las copias de los eventos colgadas, luz de riel y cartelas. La sección queda fija mientras la cámara camina por el corredor con el scroll; la copia en foco se ilumina y su cartela se lee; clic en una copia abre su evento.

FORM: Muestra de fotografía en galería, candidato 5 de 7 de la lista propia (1 hoja de contactos, 2 revista deportiva, 3 sobre de revelado, 4 credencial de prensa, 5 muestra en galería, 6 dorsal de corredor, 7 marcador del estadio). seed:89e08e5713b3e940
Raises: planos de profundidad reales en el recorrido; la luz marca el foco; el calendario es la profundidad (lo más nuevo primero y más grande); un solo rojo con un solo significado; entrar a un evento continúa el recorrido.
Signature interaction: caminata por la galería con scroll (cámara en un riel 3D), con la copia en foco iluminada. Motion: exponencial suave, revelados con clip-path como copias que se descubren; con reduced motion la galería queda quieta y legible.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Pendientes

- Nombre de la plataforma y del fotógrafo (provisorio, configurable).
- Reemplazar las fotos de stock por fotos reales del cliente.
