# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Fotógrafos de eventos (creadores).** Cubren partidos, torneos, fiestas y eventos. Suben las
  fotos, eligen cuáles son gratis y cuáles se desbloquean con coins, y siguen sus ventas.
- **Protagonistas de esos eventos (compradores).** Jugadores, familias, amigos. Entran al perfil
  de un fotógrafo buscando _sus_ fotos, las miran, y pagan con coins para quedarse con el original.
- **Visitantes.** Pueden ver perfiles y vistas previas sin cuenta; para desbloquear necesitan
  cuenta con el email confirmado.
- Uso parejo entre celular y escritorio.

## Product Purpose

Plataforma de perfiles de fotógrafos con imágenes: algunas gratis y otras que se desbloquean con
coins. NO es una red social (no hay likes, comentarios ni seguidores). Éxito: el comprador
encuentra su foto, entiende cuánto cuesta y la desbloquea sin fricción; el fotógrafo publica
rápido y ve claramente lo que ganó.

## Positioning

La foto original de pago nunca es pública: se ve una vista previa protegida (marca de agua o
desenfoque) y el original solo sale por un enlace firmado que vence en minutos, después de pagar.
El dinero lo mueve solo el backend.

## Operating Context

- Flujo del comprador: perfil del fotógrafo → galería tipo álbum → abrir foto → desbloquear con
  coins (o comprar coins si no alcanzan) → ver/descargar el original.
- Flujo del fotógrafo: activar perfil → subir fotos → precio / gratis → publicar u ocultar →
  ver ventas y ganancias (con la comisión de la plataforma descontada).
- Compra de coins con pasarela (Stripe o Mercado Pago, a definir; en desarrollo, pasarela de prueba).

## Capabilities and Constraints

- Roles: visitante, usuario, creador, admin.
- Coins enteros; precios de paquetes en centavos enteros. Moneda de ejemplo: ARS.
- Las URLs de imágenes vencen (2–5 min): las pantallas refrescan los datos cada 2 minutos.
- Vista previa de pago: marca de agua o desenfoque (`PREVIEW_STYLE`, decisión pendiente).
- Comisión de la plataforma configurable (`PLATFORM_FEE_PERCENT`).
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
2. El precio y el estado (gratis / precio / desbloqueada) se entienden de un vistazo, siempre.
3. Nunca perder el contexto: si faltan coins, se compran sin salir de la foto que se quería.
4. Claridad con el dinero: saldo visible, confirmación antes de gastar, historial legible.
5. Publicar es rápido para el fotógrafo.

## Accessibility & Inclusion

WCAG 2.2 AA: navegación completa con teclado, foco visible, contraste suficiente, textos
alternativos, respeto de `prefers-reduced-motion`.
