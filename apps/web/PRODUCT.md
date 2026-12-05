# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Fotógrafos de eventos (creadores).** Cubren partidos, torneos, fiestas y eventos. Suben las
  fotos por evento, les ponen precio (por evento o por foto) o las dejan gratis, y siguen sus ventas.
- **Protagonistas de esos eventos (compradores).** Jugadores, familias, amigos. Entran al perfil
  de un fotógrafo buscando _sus_ fotos, las miran, y las suman al carrito y las pagan juntas con Mercado Pago para quedarse con el original.
- **Visitantes.** Pueden ver perfiles y vistas previas sin cuenta; para comprar necesitan
  cuenta con el email confirmado.
- Uso parejo entre celular y escritorio.

## Product Purpose

La web de un fotógrafo que vende las fotos de sus eventos: algunas gratis y otras que se compran
con un carrito que se paga de una vez (Mercado Pago, con descuentos por cantidad). NO es una red social (no hay likes, comentarios ni seguidores). Éxito: el comprador
encuentra su foto, entiende cuánto cuesta y la compra sin fricción; el fotógrafo publica
rápido y ve claramente lo que ganó.

## Positioning

La foto original de pago nunca es pública: se ve una vista previa protegida (marca de agua o
desenfoque) y el original solo sale por un enlace firmado que vence en minutos, después de pagar.
Los precios y descuentos los calcula el backend; las fotos se entregan solo con el aviso de pago firmado.

## Operating Context

- Flujo del comprador: perfil del fotógrafo → galería tipo álbum → abrir foto → sumarla al carrito
  → pagar el pedido en Mercado Pago → ver/descargar el original en Mi cuenta.
- Flujo del fotógrafo: activar perfil → subir fotos → precio / gratis → publicar u ocultar →
  ver ventas; en "Tu web", cambiar las fotos del sitio y los descuentos.
- Pago con Mercado Pago (en desarrollo, pasarela de prueba).

## Capabilities and Constraints

- Roles: visitante, usuario, creador, admin.
- Precios en centavos enteros, en la moneda del sitio (`SITE_CURRENCY`, ARS).
- Las URLs de imágenes vencen (2–5 min): las pantallas refrescan los datos cada 2 minutos.
- Vista previa de pago: con marca de agua hasta que se compra (`PREVIEW_STYLE=watermark`, decidido).
- Descuentos por cantidad configurables por el dueño (panel → Tu web).
- **Nombre de la plataforma: pendiente.** Se usa un nombre provisorio en una sola constante.
- Todo el texto en español rioplatense (vos).

## Brand Commitments

Referencia visual del cliente: una galería/álbum de fotos limpia donde la imagen es la
protagonista (la-tercera.vercel.app, álbum de un partido). Sin marca, logo ni paleta definidos.

## Evidence on Hand

No hay fotos reales, testimonios, clientes ni métricas. No inventar fotógrafos, eventos, cifras
ni testimonios en la interfaz; los datos de prueba se cargan solo en desarrollo.

## Product Principles

1. La foto manda: la interfaz se corre para que la imagen sea lo primero.
2. El precio y el estado (gratis / precio / en el carrito / tuya) se entienden de un vistazo, siempre.
3. Nunca perder el contexto: el carrito acompaña mientras se recorre la galería.
4. Claridad con el dinero: total y descuento visibles antes de pagar, compras legibles en Mi cuenta.
5. Publicar es rápido para el fotógrafo.

## Accessibility & Inclusion

WCAG 2.2 AA: navegación completa con teclado, foco visible, contraste suficiente, textos
alternativos, respeto de `prefers-reduced-motion`.
