# Web de imágenes con coins

Plataforma de perfiles de creadores: cada creador publica imágenes; algunas se ven gratis y otras se desbloquean pagando **coins**.

## Estructura

```
apps/
  web/      React + TypeScript + Vite, React Router, TanStack Query, Tailwind
  api/      Node + Express + TypeScript, Prisma (PostgreSQL), Zod
packages/
  shared/   Constantes y esquemas Zod compartidos entre web y API
e2e/        Pruebas de punta a punta en el navegador (Playwright)
deploy/     Caddy (web + proxy + HTTPS) y scripts de copias de seguridad para producción
Dockerfile, docker-compose.prod.yml   Imágenes y stack de producción
```

## Requisitos

- Node 22.12 o superior (`nvm use`)
- pnpm 10 (`corepack enable`)
- Docker (para Postgres, Mailpit y, opcional, un S3 local con RustFS)

## Puesta en marcha

```bash
cp .env.example .env      # revisá los valores
pnpm install              # también genera el cliente de Prisma
pnpm db:up                # levanta Postgres y Mailpit en Docker
pnpm db:migrate           # aplica las migraciones
pnpm dev                  # API en :4000 y web en :5173
```

Abrí http://localhost:5173: la página de inicio muestra si la API y la base de datos están conectadas.
En desarrollo, Vite redirige `/api/*` a la API, así web y API comparten origen (necesario para la cookie de sesión).

**Emails en desarrollo:** todos los emails (verificación, recuperación) llegan a Mailpit:
http://localhost:8025. Si no tenés Docker, poné `MAIL_TRANSPORT=console` en el `.env` y
los emails aparecen en la consola de la API.

**Imágenes en desarrollo:** con `STORAGE_DRIVER=local` (el valor del `.env.example`) se guardan
en `apps/api/.storage/` y se sirven con URLs firmadas que vencen, igual que en R2. Para probar el
driver S3 real con un S3 local (RustFS, compatible con R2):

```bash
docker compose --profile s3 up -d   # RustFS en :9000 (consola :9001) + buckets privados "imagenes" y "copias"
```

y en el `.env` poné `STORAGE_DRIVER=s3` con los valores de RustFS que están comentados en `.env.example`.
El mismo comando crea el bucket público `vistas` para probar el CDN de vistas previas
(`CDN_PREVIEWS_BUCKET=vistas` y `CDN_PREVIEWS_PUBLIC_URL=http://localhost:9000/vistas`).

**Paquetes de coins de ejemplo** (para probar compras en desarrollo):

```bash
pnpm --filter @app/api packages:seed
```

Con `PAYMENT_PROVIDER=mock`, al comprar te lleva a `/pagos/prueba/:id`, una pasarela de prueba
con botones "Aprobar pago" / "Rechazar". No se cobra dinero real.

**Crear un admin:** no hay endpoint para eso a propósito. Registrá el usuario y después:

```bash
pnpm --filter @app/api admin:promote usuario@ejemplo.com
```

**Tests:** usan una base aparte (`TEST_DATABASE_URL`, tiene que terminar en `_test`) que se
borra y se recrea en cada corrida. Necesitan Postgres levantado.

**Pruebas de punta a punta (e2e):** abren un navegador real (escritorio y celular) y recorren
la app como una persona: registro con el email de Mailpit, perfil de fotógrafo, subir una foto
paga, comprar coins en la pasarela de prueba, desbloquear y abrir el original. Necesitan
Postgres, Mailpit (`pnpm db:up`), `MAIL_TRANSPORT=smtp` y `PAYMENT_PROVIDER=mock`. También
prueban "Mi cuenta" (cambiar la contraseña, cerrar sesiones) y el filtro "Para revisar" del
panel de compras; para eso crean un admin y una devolución parcial con
`pnpm --filter @app/api e2e:fixtures` (solo desarrollo y CI: en producción no corre):

```bash
pnpm --filter @app/api packages:seed
RATE_LIMIT_SCALE=50 pnpm dev            # en otra terminal (las pruebas crean muchas cuentas)
pnpm --filter @app/e2e e2e              # si `pnpm dev` no está corriendo, lo levanta solo
```

La primera vez: `pnpm --filter @app/e2e exec playwright install chromium`. Contra otro entorno
(por ejemplo el stack de producción local): `E2E_BASE_URL=http://localhost:8080 E2E_PAYMENTS=off`
(las pruebas que necesitan la base local se saltean).

## Scripts útiles

| Comando                                    | Qué hace                                                             |
| ------------------------------------------ | -------------------------------------------------------------------- |
| `pnpm dev`                                 | API y web en modo desarrollo                                         |
| `pnpm build`                               | Compila todo                                                         |
| `pnpm test`                                | Corre los tests                                                      |
| `pnpm lint`                                | ESLint (TypeScript estricto con reglas de tipos)                     |
| `pnpm typecheck`                           | Chequeo de tipos de todos los paquetes                               |
| `pnpm format`                              | Formatea con Prettier                                                |
| `pnpm check`                               | lint + formato + tipos + tests (antes de un PR)                      |
| `pnpm db:migrate`                          | Crea/aplica migraciones de Prisma                                    |
| `pnpm db:studio`                           | Abre Prisma Studio para ver los datos                                |
| `pnpm --filter @app/api maintenance`       | Corre la limpieza una vez (sesiones, compras abandonadas)            |
| `pnpm --filter @app/api images:regenerate` | Rehace miniaturas y vistas previas (ver "Creadores e imágenes")      |
| `pnpm --filter @app/api images:cdn-sync`   | Pone al día el CDN de vistas previas (ver "CDN para vistas previas") |
| `pnpm --filter @app/e2e e2e`               | Pruebas de punta a punta en el navegador (Playwright)                |

## Autenticación y roles

| Endpoint                                | Qué hace                                                          | Límite                                       |
| --------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------- |
| `GET /api/auth/csrf`                    | Devuelve el token CSRF                                            |                                              |
| `GET /api/auth/me`                      | Usuario actual o `null`                                           |                                              |
| `POST /api/auth/register`               | Crea la cuenta y envía el email de verificación                   | 5/hora por IP                                |
| `POST /api/auth/login`                  | Inicia sesión (cookie)                                            | 20/15 min por IP y 5 fallos/15 min por email |
| `POST /api/auth/logout`                 | Cierra la sesión                                                  |                                              |
| `POST /api/auth/verify-email`           | Confirma el email con el token del enlace                         | 10/15 min por IP                             |
| `POST /api/auth/resend-verification`    | Reenvía el email de verificación                                  | 3/hora por usuario                           |
| `POST /api/auth/forgot-password`        | Envía el enlace para restablecer la contraseña                    | 5/15 min por IP                              |
| `POST /api/auth/reset-password`         | Cambia la contraseña y cierra todas las sesiones                  | 10/15 min por IP                             |
| `POST /api/auth/change-password`        | Cambia la contraseña (pide la actual) y cierra las otras sesiones | 5 fallos/15 min por usuario                  |
| `GET /api/auth/sessions`                | Dispositivos con la sesión abierta                                |                                              |
| `DELETE /api/auth/sessions/:id`         | Cierra la sesión de otro dispositivo                              |                                              |
| `POST /api/auth/sessions/revoke-others` | Cierra todas las sesiones menos la actual                         |                                              |
| `POST /api/creator/activate`            | Activa el perfil de creador (email confirmado)                    |                                              |

Cómo está protegido:

- **Contraseñas** con argon2id. El login tarda lo mismo exista o no el email, y el error es el mismo.
- **Sesión** en cookie `httpOnly`, `SameSite=Lax` y `Secure` en producción (con prefijo `__Host-`).
  En la base se guarda solo el hash SHA-256 del token. Dura 30 días y se renueva sola con el uso.
- **CSRF:** todo `POST/PUT/PATCH/DELETE` necesita la cabecera `X-CSRF-Token` (el frontend la
  agrega solo). Los webhooks de pago (`/api/webhooks/*`) quedan exentos porque se verifican por firma.
- **Tokens de email** de un solo uso, guardados como hash: verificación (24 h) y recuperación (1 h).
- **Sin enumeración de cuentas:** registro y "olvidé mi contraseña" responden igual exista o no el email.
- **Mi cuenta:** se cambia la contraseña con la actual; las otras sesiones se cierran y llega
  un email de aviso. También se ven los dispositivos con la sesión abierta (navegador, sistema y
  última actividad, que se actualiza como mucho cada 10 minutos) y se pueden cerrar.
- **Roles:** middlewares `requireAuth`, `requireVerifiedEmail`, `requireRole('ADMIN')` y
  `requireCreator` en `apps/api/src/middlewares/auth-guards.ts`.

## Creadores e imágenes

| Endpoint                                  | Qué hace                                                          | Límite              |
| ----------------------------------------- | ----------------------------------------------------------------- | ------------------- |
| `GET /api/creators`                       | Fotógrafos con fotos publicadas, paginado (`?cursor=&limit=`)     |                     |
| `GET /api/creators/:handle`               | Perfil público (nombre, bio, avatar, portada)                     |                     |
| `GET /api/creators/:handle/images`        | Galería paginada (`?cursor=&limit=`), solo vistas previas         |                     |
| `GET /api/images/:id`                     | Ficha pública de una imagen                                       |                     |
| `GET /api/images/:id/original`            | URL firmada del original (2 min) si hay permiso                   | 30/min por usuario  |
| `GET /api/creator/images`                 | Mis imágenes (creador)                                            |                     |
| `POST /api/creator/images`                | Subir imagen (multipart: `file`, `title`, `isPaid`, `priceCoins`) | 60/hora por usuario |
| `PATCH /api/creator/images/:id`           | Editar título, precio, gratis/pago, publicar/ocultar              |                     |
| `DELETE /api/creator/images/:id`          | Borrar (no se puede si alguien ya la compró: ocultala)            |                     |
| `PATCH /api/creator/profile`              | Editar nombre y bio                                               |                     |
| `POST /api/creator/profile/avatar\|cover` | Subir avatar o portada                                            | 60/hora por usuario |
| `GET /api/creator/stats`                  | Resumen de ventas: cantidad, bruto, comisión y neto en coins      |                     |

Pantallas: `/` (inicio con la lista de fotógrafos), `/c/:handle` (perfil público con visor; `?foto=<id>`
abre una foto directamente) y `/creador` (panel: subir con arrastrar y soltar, editar, publicar/ocultar,
borrar, resumen de ventas y, en la pestaña Perfil, portada, avatar, nombre y bio).

Cómo se protege el original:

- **Bucket privado.** Ninguna imagen tiene URL pública: todo se entrega con URLs firmadas que
  vencen (originales en 2 min, vistas previas en 5 min; configurable entre 2 y 5).
- **La API pública nunca devuelve la clave del original.** Solo miniatura (480 px) y vista previa.
  Si la imagen es de pago, ambas son más chicas (960 px) y llevan marca de agua o desenfoque
  (`PREVIEW_STYLE`). Al pasar una imagen de gratis a pago se regeneran con la protección.
- **Miniatura limpia:** cada foto de pago guarda además una miniatura **sin** marca (480 px),
  que la API solo firma para su creador y para quien ya la desbloqueó. Así en las grillas
  (perfil, "Mis fotos") esas personas ven la foto limpia; el resto ve la protegida. La base
  impide que una foto gratis tenga miniatura limpia.
- **Regenerar** (`images:regenerate`): vuelve a crear miniaturas y vistas previas desde los
  originales. Usarlo después de cambiar `PREVIEW_STYLE` (todas las fotos) o, una sola vez
  después de actualizar, con `--solo-faltantes` para las fotos de pago subidas antes de que
  existiera la miniatura limpia. Va de a una foto, se puede cortar y volver a correr, y si una
  falla sigue con las demás (termina con código 1). En producción:

  ```bash
  docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrate \
    pnpm exec tsx src/scripts/regenerate-images.ts --solo-faltantes
  ```

- **El original solo sale** por `GET /api/images/:id/original`, y solo si la imagen es gratis,
  quien pide es su creador o ya la desbloqueó (`apps/api/src/modules/images/image-access.ts`).
- **Subidas:** se mira el tipo real del archivo (bytes, no la extensión), solo JPG/PNG/WebP,
  tamaño máximo `MAX_UPLOAD_MB`, límite de píxeles contra "bombas" de descompresión, y se
  re-codifica la imagen sin metadatos (se borran EXIF y GPS).
- Imágenes ocultas: no aparecen en público, pero quien ya pagó las sigue pudiendo abrir.

### CDN para vistas previas (opcional)

Sin configurar, todo funciona como arriba: cada miniatura y vista previa sale con una URL
firmada. Con muchas visitas conviene servir las vistas previas **protegidas** desde un CDN
(menos pedidos a la API y al bucket, y el navegador las guarda más tiempo):

- Es un **bucket público aparte** (`CDN_PREVIEWS_BUCKET`), en el mismo R2/S3 y con las mismas
  credenciales. Solo guarda una **copia** de la miniatura y la vista previa con marca de agua (o
  desenfoque) de las fotos **de pago, publicadas y de fotógrafos activos**. Nunca originales ni
  miniaturas limpias: la API no las copia, la base lo impide (`cdn_previews` solo en fotos de
  pago) y la configuración rechaza usar el bucket de los originales.
- La copia privada sigue existiendo siempre. Las URLs de quien compró (miniatura limpia) y del
  original siguen firmadas y cortas, como siempre.
- Las fotos gratis no van al CDN (decisión pendiente, ver abajo).
- Al ocultar, retirar, borrar o pasar a gratis una foto, o suspender al fotógrafo, sus copias se
  borran del bucket público en el momento. Si el bucket falla, la acción del usuario sigue igual y
  la limpieza periódica lo corrige después (`cdn` en el log de la limpieza).
- **Caché:** el CDN y el navegador pueden guardar cada copia `CDN_PREVIEWS_MAX_AGE_SECONDS` (1 h
  por defecto). Una foto retirada puede seguir viéndose ese tiempo para quien ya tenga el
  enlace; si es urgente, purgá esa URL en el CDN (en Cloudflare: Caching → Purge).

Cómo activarlo (Cloudflare R2):

1. Crear otro bucket (p. ej. `imagenes-vistas`) y conectarle un dominio propio
   (Settings → Public access → Custom domain, p. ej. `vistas.ejemplo.com`). No activar el
   listado: solo se tiene que poder leer un archivo por su nombre.
2. En `.env.production`: `CDN_PREVIEWS_BUCKET=imagenes-vistas`,
   `CDN_PREVIEWS_PUBLIC_URL=https://vistas.ejemplo.com` y `PREVIEWS_CDN_ORIGIN` con el mismo
   origen (para la Content-Security-Policy de Caddy). Las credenciales de `S3_*` tienen que poder
   escribir en ese bucket.
3. Reiniciar la API y copiar las fotos que ya existen (la limpieza periódica también lo hace, de
   a 200 fotos por pasada; una foto que falla siempre queda en el log y no frena a las demás):

   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrate \
     pnpm exec tsx src/scripts/sync-cdn.ts
   ```

Para **apagarlo** sin dejar copias: sacar `CDN_PREVIEWS_PUBLIC_URL` (dejando el bucket), reiniciar
y correr el mismo comando, que borra todas las copias. Después se puede sacar `CDN_PREVIEWS_BUCKET`.

## Billetera, compras y desbloqueos

| Endpoint                                  | Qué hace                                                     | Límite              |
| ----------------------------------------- | ------------------------------------------------------------ | ------------------- |
| `GET /api/coin-packages`                  | Paquetes de coins a la venta (público)                       |                     |
| `GET /api/wallet`                         | Mi saldo                                                     |                     |
| `GET /api/wallet/transactions`            | Mis movimientos, paginados (`?cursor=&limit=`)               |                     |
| `POST /api/wallet/purchases`              | Inicia una compra (`{ packageId }`) y devuelve `checkoutUrl` | 20/hora por usuario |
| `GET /api/wallet/purchases/:id`           | Estado de una compra mía                                     |                     |
| `POST /api/wallet/purchases/:id/simulate` | **Solo pasarela de prueba:** aprobar o rechazar el pago      |                     |
| `POST /api/webhooks/payments/<pasarela>`  | Aviso de la pasarela (`mock`, `stripe` o `mercadopago`)      |                     |
| `POST /api/images/:id/unlock`             | Desbloquea una imagen con coins (201 nuevo / 200 ya estaba)  | 30/min por usuario  |
| `GET /api/unlocks`                        | Mis fotos desbloqueadas (solo lectura), paginadas            |                     |

Comprar y desbloquear exigen el email confirmado. Pantallas: `/billetera` (saldo, paquetes e
historial), `/mis-fotos` (lo desbloqueado, el visor abre el original), el diálogo de desbloqueo en
`/c/:handle` (muestra precio y saldo; si no alcanza, ofrece paquetes y después de pagar vuelve a la
misma foto), la pasarela de prueba en `/pagos/prueba/:id` y la vuelta desde Stripe/Mercado Pago en
`/pagos/resultado/:id` (espera el aviso; volver de la pasarela no acredita nada).

Cómo se protege el dinero:

- **Solo el backend mueve coins.** Todos los cambios de saldo pasan por
  `apps/api/src/modules/coins/ledger.ts`, dentro de una transacción y con la wallet bloqueada.
  Cada cambio deja una fila inmutable en `coin_transactions` con el saldo resultante.
- **Comprar coins** crea la compra en `PENDING` (con coins y precio "congelados") y manda al
  usuario a la pasarela. Las coins se acreditan **solo** cuando llega el webhook con firma válida
  (`apps/api/src/modules/payments/`): se bloquea la compra (`FOR UPDATE`), se verifica que el monto
  y la moneda coincidan y se acredita una sola vez. Un webhook repetido no suma de nuevo; un
  segundo pago distinto para la misma compra, o un id de pago ya usado, no acreditan y quedan
  en el log como error para revisar a mano.
- **Firma de la pasarela de prueba:** `X-Mock-Signature: t=<unix>,v1=<HMAC-SHA256>` sobre
  `t.cuerpo`, con `MOCK_PAYMENT_WEBHOOK_SECRET`. Se rechazan firmas inválidas y webhooks de más
  de 5 minutos. El botón "Aprobar pago" arma un webhook firmado y lo pasa por la misma
  verificación que uno real. La pasarela de prueba no arranca con `NODE_ENV=production`.
- **Desbloquear** es una sola transacción (`apps/api/src/modules/coins/unlock.service.ts`):
  1. Lee la imagen con `FOR SHARE` (el creador no puede cambiar el precio a mitad de camino).
  2. Bloquea las wallets del comprador y del creador con `SELECT … FOR UPDATE`, siempre en el
     mismo orden (evita deadlocks).
  3. Si ya estaba desbloqueada, responde 200 sin cobrar (idempotente). El `UNIQUE (user, image)`
     de la base es la última barrera.
  4. Verifica el saldo (402 `INSUFFICIENT_COINS` si no alcanza), crea el unlock y registra:
     `UNLOCK_SPEND` (−precio) al comprador, `UNLOCK_EARN` (+precio) y `FEE` (−comisión) al creador.
- **Comisión:** `PLATFORM_FEE_PERCENT` (entero de 0 a 100). Se calcula con enteros y se redondea
  hacia abajo: la fracción queda para el creador (precio 7 al 20 % → comisión 1, creador 6).
  La ganancia de la plataforma es la suma de los movimientos `FEE` (o de `unlocks.fee_coins`).
- **Tests de dinero** (`apps/api/test/unlock.test.ts`, `payments.test.ts`): pedidos simultáneos
  de la misma imagen, saldo justo para una sola de dos, desbloqueos cruzados entre creadores,
  webhooks repetidos y simultáneos, firmas falsas o vencidas, montos que no coinciden, y que el
  saldo siempre sea igual a la suma de los movimientos.

## Pagos reales (Stripe o Mercado Pago)

Se elige con `PAYMENT_PROVIDER` (`mock`, `stripe` o `mercadopago`); las dos pasarelas reales
están implementadas porque la elección es del cliente. Cada una cumple la interfaz
`PaymentProvider` (`apps/api/src/modules/payments/`): crea el checkout y traduce sus avisos a
eventos. **Ninguna mueve coins**: eso lo hace `payments.service.ts` y solo con un aviso verificado.

| Pasarela     | Checkout                   | Cómo se verifica el aviso                                                                                                                 |
| ------------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Stripe       | Checkout Session           | `Stripe-Signature`: HMAC-SHA256 de `t.cuerpo` con `STRIPE_WEBHOOK_SECRET`, máximo 5 min de antigüedad                                     |
| Mercado Pago | Checkout Pro (preferencia) | `x-signature`: HMAC-SHA256 de `id:…;request-id:…;ts:…;` con `MERCADOPAGO_WEBHOOK_SECRET`, **y además** se consulta el pago a la API de MP |

Flujo: `POST /api/wallet/purchases` crea la compra `PENDING` y el checkout → el usuario paga en
la pasarela → vuelve a `/pagos/resultado/:id`, que espera → llega el aviso firmado → se acredita
(una sola vez, verificando monto y moneda). Volver a la web **no** acredita nada.

**Devoluciones y contracargos.** Stripe `charge.refunded` (total) y `charge.dispute.created`;
Mercado Pago pagos en `refunded` o `charged_back`. Se quitan las coins con un movimiento
`PURCHASE_REVERSAL` y la compra pasa a `REFUNDED`. Si el usuario ya gastó parte, se quita lo que
tenga (el saldo nunca queda negativo) y lo que falta queda en `coin_purchases.unrecovered_coins`
(y en el log como error) para revisar.

**Para revisar a mano** (en el panel: Compras → Estado → "Para revisar"):

- **Devolución parcial** (Stripe `charge.refunded` con una parte; Mercado Pago pago `approved`
  con `transaction_amount_refunded`): se guarda el total devuelto en `refunded_cents`, sin tocar
  coins. Los avisos repetidos o atrasados no suman dos veces. Si el aviso llega antes de que se
  acreditara la compra, primero se acredita.
- **Contracargo ganado** (Stripe `charge.dispute.closed` con `won`): las coins se quitaron al
  abrirse la disputa; la compra queda marcada (`dispute_won_at`) y el panel muestra cuántas
  hay que devolver con un ajuste.

**Configurar Stripe**

1. Dashboard → Developers → API keys: copiá la secret key a `STRIPE_SECRET_KEY`.
2. Webhooks → agregar endpoint `<PAYMENT_WEBHOOK_BASE_URL>/api/webhooks/payments/stripe` con los
   eventos listados en `.env.example`. Copiá el "signing secret" a `STRIPE_WEBHOOK_SECRET`.
3. En desarrollo: `stripe listen --forward-to localhost:4000/api/webhooks/payments/stripe` y usá
   el `whsec_…` que imprime. Tarjeta de prueba: `4242 4242 4242 4242`.

**Configurar Mercado Pago**

1. Tus integraciones → crear aplicación (Checkout Pro) → credenciales: `MERCADOPAGO_ACCESS_TOKEN`.
2. Webhooks → activar el evento **Pagos** y copiar la "clave secreta" a `MERCADOPAGO_WEBHOOK_SECRET`.
   La URL de aviso la manda la API en cada compra (`notification_url`).
3. En desarrollo Mercado Pago no llega a `localhost`: levantá un túnel (p. ej.
   `cloudflared tunnel --url http://localhost:4000`) y poné su URL en `PAYMENT_WEBHOOK_BASE_URL`.
   Probá con usuarios y tarjetas de prueba de Mercado Pago.

**Monedas.** Los precios se guardan siempre en centavos enteros. En las monedas sin centavos
(JPY, CLP, PYG, KRW, ISK, etc.) el precio del paquete tiene que ser un número entero: el panel y la
API rechazan, por ejemplo, ¥1.500,50 (también si se cambia solo la moneda o solo el precio).
Stripe recibe cada monto en el formato de su moneda (¥1.500 → `1500`, 5 ISK → `500`, 1,50 KWD →
`1500`) y los avisos se vuelven a pasar a centavos antes de comparar.

Si la pasarela no responde al crear el checkout, la API devuelve 502 y la compra queda `FAILED`.
Si Mercado Pago no responde al consultar un pago, el aviso recibe 503 y Mercado Pago lo reintenta.

## Administración y moderación

El panel está en `/admin` (en el menú de usuario aparece "Administración" solo para admins).
La API repite el chequeo en cada pedido: `requireRole('ADMIN')` en todo `/api/admin/*`.
Ninguna respuesta del panel se cachea (`Cache-Control: private, no-store`).

| Endpoint                                      | Qué hace                                                                |
| --------------------------------------------- | ----------------------------------------------------------------------- |
| `GET /api/admin/overview`                     | Cifras: usuarios, fotos, desbloqueos, comisiones, ventas, sin recuperar |
| `GET /api/admin/images`                       | Todas las fotos (filtros: estado, con denuncias, búsqueda)              |
| `POST /api/admin/images/:id/moderation`       | Retirar o restaurar una foto (con motivo)                               |
| `GET /api/admin/images/:id/original`          | URL firmada del original para revisar (queda registrado)                |
| `GET /api/admin/reports`                      | Denuncias abiertas, resueltas o descartadas                             |
| `POST /api/admin/reports/:id/resolution`      | Descartar la denuncia o retirar la foto (con motivo)                    |
| `POST /api/admin/creators/:id/status`         | Suspender o reactivar a un fotógrafo (con motivo)                       |
| `GET /api/admin/users?q=`                     | Buscar por email o @usuario                                             |
| `GET /api/admin/users/:id` y `/transactions`  | Ficha, saldo y movimientos                                              |
| `POST /api/admin/users/:id/adjustments`       | Ajuste de coins (`ADJUSTMENT`) con motivo e `idempotencyKey`            |
| `GET /api/admin/purchases`                    | Compras (filtros: estado, email y `review` para revisar)                |
| `GET/POST /api/admin/packages`, `PATCH …/:id` | Paquetes de coins: listar, crear, editar, pausar                        |
| `GET /api/admin/actions`                      | Registro de acciones, paginado (`cursor`; `targetId` acepta hasta 5)    |
| `POST /api/images/:id/reports`                | Cualquier usuario con sesión denuncia una foto (10 por hora)            |

Reglas:

- **Ajustes de coins:** atómicos (bloquean la billetera), nunca dejan el saldo en negativo,
  tope de 100.000 coins por ajuste y una clave de idempotencia por formulario: un doble clic o
  un reintento aplica el ajuste **una sola vez**.
- **Retirar una foto** la saca del sitio, también para quienes la compraron, y cierra sus
  denuncias abiertas. **Restaurar** la deja oculta: el fotógrafo decide si la vuelve a publicar.
  El fotógrafo no puede republicar una foto retirada.
- **Suspender a un fotógrafo** oculta su perfil y sus fotos.
- **Originales:** el admin los ve con la misma URL firmada corta; cada apertura queda registrada.
- **Paquetes:** el precio se escribe en pesos ("1.500,50") y viaja y se guarda en centavos
  enteros. Cambiarlo no afecta compras ya iniciadas. No se borran: se pausan.
- **Registro (`admin_actions`):** cada acción guarda quién, qué, sobre qué y el motivo. Es de
  solo agregar: la base rechaza `UPDATE` y `DELETE`.

## Producción: varias instancias, limpieza y caché

- **Rate limit compartido en Postgres** (tabla `rate_limit_hits`): los contadores valen para
  todas las instancias de la API. Cada incremento es un `INSERT … ON CONFLICT` atómico.
- **Limpieza periódica** (`MAINTENANCE_INTERVAL_MINUTES`, 60 por defecto; 0 la apaga): borra
  sesiones, tokens y contadores vencidos, y pasa a `FAILED` las compras `PENDING` de más de
  `PENDING_PURCHASE_TTL_HOURS` (24 h). Es seguro: si el pago se aprueba después, el webhook
  igual acredita (una sola vez). Si preferís un cron externo, poné 0 y corré
  `node apps/api/dist/maintenance.js` (en desarrollo: `pnpm --filter @app/api maintenance`).
- **Vistas previas cacheables:** las URLs firmadas de miniaturas, vistas previas, avatares y
  portadas se firman por ventanas fijas, así dos pedidos seguidos reciben **la misma** URL y el
  navegador (o un CDN) la reutiliza. En S3/R2 se suben con `Cache-Control` de un año (el
  contenido de una clave nunca cambia). Los **originales** se firman siempre de cero y vencen a
  los 2–5 minutos.

## Deploy

Todo sale de un único `Dockerfile` con cuatro imágenes:

| Imagen   | Qué es                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api`    | La API compilada (`node dist/server.js`), sin dependencias de desarrollo, usuario no root, con healthcheck y cierre ordenado (`SIGTERM`).               |
| `web`    | Caddy con la web compilada: sirve los archivos, manda `/api/*` a la API, saca el certificado HTTPS y pone las cabeceras de seguridad (CSP, HSTS, etc.). |
| `tools`  | Para tareas de una sola vez: migraciones (comando por defecto), `admin:promote`, `packages:seed`.                                                       |
| `backup` | Copia diaria de la base con `pg_dump`, subida a un bucket aparte con `rclone` (ver "Copias de seguridad").                                              |

Web y API quedan en el **mismo dominio** (la cookie de sesión `__Host-` lo necesita) y los
avisos de pago llegan a `https://<dominio>/api/webhooks/payments/<pasarela>`.

### Opción A: un servidor con Docker (VPS)

1. Crear el bucket **privado** en Cloudflare R2 y un token con permiso de lectura/escritura
   solo sobre ese bucket.
2. Apuntar el DNS del dominio al servidor (Caddy necesita los puertos 80 y 443 abiertos).
3. Configurar y levantar:

   ```bash
   cp .env.production.example .env.production   # completar todo lo que dice CAMBIAR
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
   ```

   Orden de arranque: `db` → `migrate` (aplica migraciones y termina) → `api` (cuando está
   sana) → `web`. Para actualizar, `git pull` y el mismo comando: las migraciones nuevas se
   aplican antes de que arranque la API nueva.

   **Sin compilar en el servidor:** el CI publica las imágenes en GHCR (ver "Integración
   continua"). En `.env.production` poné `IMAGES_PREFIX=ghcr.io/<usuario>/<repositorio>` (en
   minúsculas) e `IMAGE_TAG=latest` (o un tag fijo como `1.2.0` para poder volver atrás), y:

   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production pull
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d --no-build
   ```

   Si los paquetes de GHCR son privados, antes hace falta `docker login ghcr.io` en el
   servidor con un token de GitHub con permiso `read:packages`.

4. Primer admin y paquetes (una sola vez):

   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrate \
     pnpm exec tsx src/scripts/promote-admin.ts admin@ejemplo.com
   ```

   Los paquetes de coins se crean desde el panel de admin (Paquetes).

5. En la pasarela, registrar la URL de avisos (ver "Pagos reales").
6. Configurar las copias de seguridad y el monitoreo (secciones siguientes).

### Opción B: una plataforma (Render, Railway, Fly.io, etc.)

Usar las mismas imágenes: `api` como servicio, `tools` como paso previo a cada deploy (o
"release command") y `web` con `SITE_ADDRESS=:80` si la plataforma ya pone el HTTPS. En ese
caso `TRUST_PROXY=2` (el proxy de la plataforma + Caddy). La base puede ser un Postgres
administrado: solo cambia `DATABASE_URL`, y las copias suelen venir incluidas (si no, `backup`
corre igual como un servicio más, con `PGHOST`, `PGUSER`, `PGPASSWORD` y `PGDATABASE`).

### Probar el stack de producción en local

Se puede levantar con `SITE_ADDRESS=:80`, `HTTP_PORT=8080`, un S3 local y Mailpit, y correr
las pruebas e2e contra `http://localhost:8080`. Así se probó: migraciones, API sana, cabeceras,
CSP con las fotos del bucket, emails por SMTP, cierre ordenado, errores enviados a un Sentry
falso y una copia de seguridad subida al bucket.

## Copias de seguridad

El servicio `backup` hace una copia de la base por día a la hora `BACKUP_HOUR` (UTC; 3 =
medianoche en Argentina):

1. `pg_dump` en formato comprimido, y comprueba que la copia se pueda leer.
2. La sube al bucket de copias (`BACKUP_S3_*`). Tiene que ser un **bucket aparte** del de las
   fotos, con claves propias limitadas a ese bucket.
3. Borra las copias viejas: en el disco del servidor guarda `BACKUP_KEEP_DAYS` (7) y en el
   bucket `BACKUP_REMOTE_KEEP_DAYS` (30).
4. Avisa a `BACKUP_PING_URL` si está configurada (por ejemplo, healthchecks.io): si un día la
   copia falla o no llega el aviso, el monitor manda un email.

Si falla, lo registra y vuelve a intentar al día siguiente. **Sin `BACKUP_S3_BUCKET` las copias
quedan solo en el disco del servidor**, y si se pierde el servidor se pierden con él.

Comandos (con `C="docker compose -f docker-compose.prod.yml --env-file .env.production"`):

```bash
$C exec backup backup-now                 # copia en este momento (por ejemplo, antes de un cambio grande)
$C exec backup restore --list             # copias en el disco y en el bucket
$C stop api                               # antes de restaurar, frenar la API
$C exec backup restore ultima --confirmar # restaura la más nueva (o el nombre de un archivo)
$C start api
```

**Probar una copia sin tocar la base de verdad:** `--en` restaura en otra base (si no existe, la
crea) y la API sigue usando la de siempre, así que no hace falta frenarla:

```bash
$C exec backup restore ultima --en imagenes_prueba --confirmar
$C exec db psql -U app -d imagenes_prueba -c 'select count(*) from users'
$C exec db dropdb -U app imagenes_prueba   # al terminar
```

`--de <base>` busca las copias de otra base (por defecto, las de `PGDATABASE`), también con
`--list`. Los nombres de base solo aceptan minúsculas, números y `_`.

**Copias cifradas (opcional):** con `BACKUP_ENCRYPTION_PASSWORD`, rclone cifra cada copia antes
de subirla (carpeta `postgres-cifrado/` del bucket). Sin la clave no se pueden leer, aunque
alguien tenga acceso al bucket. **Si se pierde la clave, se pierden las copias**: guardala
también fuera del servidor. `restore` la usa sola; con una clave equivocada no restaura nada. Al
activarla, las copias sin cifrar de antes quedan en `postgres/` y no se borran solas.

`restore` **reemplaza** los datos actuales, en una sola transacción: si algo falla, la base queda
como estaba. Si la copia no está en el disco, la baja del bucket. Las fotos no entran en la copia
(están en R2). Conviene probar una restauración cada tanto: la copia probada en esta etapa
se restauró desde el bucket después de borrar los datos, y volvieron completos.

## Monitoreo

- **La web está arriba:** un monitor externo (UptimeRobot, Better Stack, etc.) que consulte
  `https://<dominio>/api/health` cada pocos minutos. Responde 200 si la API y la base andan, y 503
  si la base está caída. Docker además reinicia la API si su healthcheck falla.
- **Errores:** con `SENTRY_DSN` (Sentry, o GlitchTip, que es compatible y se puede alojar uno
  mismo) se reportan los errores inesperados de la API (los 500), los de la limpieza periódica,
  los del proceso y los del navegador. La web los manda a `POST /api/client-errors` (con CSRF,
  rate limit por IP y como mucho 5 por página) y la API los reenvía. **No se mandan** emails,
  cookies, cabeceras, cuerpos ni la query de las URLs (ahí viajan tokens): del usuario solo va
  el id. Sin DSN los errores quedan igual en los logs. Cada error lleva el commit desplegado
  (`APP_RELEASE`, lo completa el CI).
- **Errores del navegador con el código original:** la web se compila con source maps
  "ocultos" que **no se publican**: el `Dockerfile` los pasa a la imagen de la API
  (`WEB_SOURCEMAPS_DIR`) y la API traduce el stack antes de mandarlo (por ejemplo
  `src/pages/CreatorProfilePage.tsx:42:7` en vez de `index-a1b2.js:1:20345`). No hace falta subir nada a
  Sentry ni ningún token.
- **Copias:** el aviso de `BACKUP_PING_URL` (ver arriba).
- Si una página de la web se rompe, se muestra una pantalla propia con "Recargar la página" e
  "Ir al inicio", y el error se reporta.

## Seguridad

Resumen de las protecciones (el detalle está en cada sección):

- **Sesión:** cookie `__Host-`, `httpOnly`, `Secure`, `SameSite=Lax`; contraseñas con argon2id;
  mismo tiempo de respuesta exista o no el email; al restablecer la clave se cierran todas las sesiones.
- **CSRF** con doble envío firmado; **CORS** cerrado a `WEB_ORIGINS`; **Helmet** en la API y
  CSP estricta en la web (sin scripts de terceros; imágenes solo del propio sitio y del bucket).
- **Rate limits** compartidos en Postgres (login, registro, emails, subidas, desbloqueos,
  compras, denuncias, originales y webhooks con firma inválida). `RATE_LIMIT_SCALE` los
  multiplica solo para CI/e2e: en producción la API no arranca si no vale 1.
- **Originales:** bucket privado y URL firmada de 2–5 minutos, solo para quien puede verla.
- **Dinero:** solo el backend mueve coins, solo por webhook firmado, en transacciones atómicas y
  con reglas en la base (ver "Reglas de integridad").
- **URLs que recibe la web** (imágenes, pasarela) se validan con Zod: solo rutas del mismo
  sitio o `http(s)`, nunca `javascript:` ni `data:`.
- **Subidas:** tamaño máximo, tipo real por los bytes, límite de píxeles y sin EXIF.
- **Logs** sin cookies ni cabeceras de autorización; errores sin detalles internos.
- **Dependencias:** `pnpm audit` en el CI (falla con vulnerabilidades altas). Los parches de
  dependencias indirectas están en `overrides` de `pnpm-workspace.yaml`.
- **Variables de entorno** validadas al arrancar: en producción exige HTTPS, R2, SMTP, una
  pasarela real y límites sin aflojar.

## Integración continua (GitHub Actions)

`.github/workflows/ci.yml` corre en cada push y pull request:

- **check:** `pnpm check` (lint, formato, tipos y tests con Postgres), `pnpm build` y `pnpm audit`.
- **e2e:** las pruebas de Playwright con Postgres y Mailpit; si fallan, sube el reporte.
- **docker:** compila las cuatro imágenes (no las publica).
- **publish:** solo en `main` y en tags `v*` (por ejemplo `v1.2.0`), y solo si todo lo anterior
  pasó: publica las imágenes en GHCR como `ghcr.io/<repositorio>-api`, `-web`, `-tools` y
  `-backup`, con los tags `latest` (main), `sha-<commit>` y la versión del tag. La marca y el
  límite de subida quedan dentro de la imagen web: se toman de las variables del repositorio
  `VITE_BRAND_NAME` y `MAX_UPLOAD_MB` (Settings → Secrets and variables → Actions → Variables).

No usa secretos propios: las pruebas corren con la pasarela de prueba y la publicación usa el
token que GitHub le da a cada ejecución.

## Reglas de integridad en la base de datos

Además de la validación en la API, Postgres rechaza estados inválidos
(ver el final de `apps/api/prisma/migrations/*_init/migration.sql`):

- `wallets.balance_coins >= 0`: el saldo nunca es negativo.
- `coin_transactions` es **inmutable**: un trigger bloquea `UPDATE`, `DELETE` y `TRUNCATE`.
  Los errores se corrigen con un movimiento nuevo (`REFUND` o `ADJUSTMENT`).
- El signo de cada movimiento coincide con su tipo (un gasto siempre es negativo, una compra positiva).
- Compra devuelta (`REFUNDED`) ⇔ tiene `refunded_at`; las coins no recuperadas van de 0 a las compradas.
- Un `ADJUSTMENT` exige el admin que lo hizo y una nota.
- Imagen gratis ⇒ sin precio; imagen de pago ⇒ precio entero > 0. Solo JPG, PNG y WebP.
- Solo una imagen de pago puede tener miniatura limpia (`clean_thumb_key`).
- `unlocks` es único por `(user_id, image_id)` y `coin_purchases.provider_payment_id` es único:
  no se cobra ni se acredita dos veces.
- Emails en minúsculas; coins y montos siempre enteros.
- `admin_actions` es de solo agregar (trigger) y `idempotency_key` solo existe en ajustes.
- Una sola denuncia abierta por persona y foto; motivo dentro de la lista permitida.
- Lo devuelto en una devolución parcial va de 0 al precio de la compra, y solo una compra
  revertida puede tener un contracargo ganado.

## Decisiones pendientes del cliente

- Pasarela de pago: Mercado Pago o Stripe (`PAYMENT_PROVIDER`). Las dos están listas; falta
  elegir, crear la cuenta y cargar las credenciales.
- Qué hacer cuando una devolución o contracargo llega después de que el usuario gastó las coins
  (hoy: se quita lo que tenga y el resto queda anotado; ¿bloquear la cuenta? ¿descontar al creador?).
- Devoluciones parciales: hoy no quitan coins (quedan marcadas en el panel para resolver a mano).
- Contracargos ganados: ¿las coins se devuelven solas? Hoy quedan marcados en el panel y el
  equipo las devuelve con un ajuste.
- Porcentaje de comisión de la plataforma (`PLATFORM_FEE_PERCENT`, hoy 20 % de ejemplo) y si
  el redondeo favorece al creador (actual) o a la plataforma.
- Retiros de creadores (`PAYOUT`): si existen, cómo y con qué mínimos.
- Límites de precio por imagen (`PRICE_MIN_COINS`/`PRICE_MAX_COINS`) y tamaño máximo de subida (`MAX_UPLOAD_MB`).
- Vista previa de pago con marca de agua o desenfocada (`PREVIEW_STYLE`).
- Nombre de la plataforma: hoy "Tribuna" de ejemplo, se cambia con `VITE_BRAND_NAME` en el `.env`.
- Diseño "programa de partido" (ver `apps/web/DESIGN.md`): solo modo claro (el visor es oscuro);
  si hace falta modo oscuro, es una decisión nueva. Tipografía Archivo (libre, autoalojada).
- Paquetes de coins, sus precios y la moneda (hay 3 de ejemplo en ARS con `packages:seed`).
- Proveedor de emails en producción (Resend, Amazon SES, etc.): solo hace falta configurar SMTP.
- Si quien compró una foto que después se **retira** recibe la devolución de sus coins (hoy no:
  el admin puede hacerlo a mano con un ajuste).
- Si al **suspender** a un fotógrafo los compradores pierden el acceso a sus fotos (hoy sí).
- Dónde se aloja (servidor propio con Docker o una plataforma) y el dominio definitivo.
- Rate limits por IP: en un estadio o club mucha gente comparte la misma IP (wifi). Hoy son 5
  registros por hora por IP; si el público compra en el lugar, conviene revisarlos.
- La comisión se cambia por variable de entorno (`PLATFORM_FEE_PERCENT`), no desde el panel:
  ¿hace falta editarla desde ahí?
- Servicio de seguimiento de errores: Sentry (hay plan gratis) o GlitchTip alojado por uno mismo;
  y quién recibe las alertas (de errores, de la web caída y de las copias que fallan).
- Cuántos días se guardan las copias de la base (hoy 7 en el servidor y 30 en el bucket).
- CDN de vistas previas: si se usa, con qué dominio y cuánto tiempo puede guardar cada copia
  (`CDN_PREVIEWS_MAX_AGE_SECONDS`, hoy 1 h: es lo que tarda en dejar de verse una foto retirada
  si nadie purga el CDN). Si las fotos **gratis** también van al CDN (hoy no: solo las vistas
  previas protegidas de las de pago).
- Monedas de los paquetes: si se cobra en una moneda sin centavos (CLP, PYG, JPY…), los precios
  tienen que ser enteros.

## Pendientes técnicos

- Ganancias del creador y coins compradas están en la **misma** wallet (las ganancias se pueden
  gastar). Si se habilitan retiros, hace falta separar el saldo "retirable".
- CDN: avatares y portadas siguen con URLs firmadas (podrían ir al CDN, son públicas).
- El job `publish` del CI todavía no corrió: la rama `main` no existe (hoy se trabaja en otra
  rama). Va a correr con el primer push a `main` o el primer tag `v*`.
