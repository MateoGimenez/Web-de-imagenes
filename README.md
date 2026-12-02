# Web de imágenes con coins

Plataforma de perfiles de creadores: cada creador publica imágenes; algunas se ven gratis y otras se desbloquean pagando **coins**.

## Estructura

```
apps/
  web/      React + TypeScript + Vite, React Router, TanStack Query, Tailwind
  api/      Node + Express + TypeScript, Prisma (PostgreSQL), Zod
packages/
  shared/   Constantes y esquemas Zod compartidos entre web y API
```

## Requisitos

- Node 22.12 o superior (`nvm use`)
- pnpm 10 (`corepack enable`)
- Docker (para Postgres, Mailpit y, opcional, MinIO)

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
driver S3 real con MinIO:

```bash
docker compose --profile s3 up -d   # MinIO en :9000 (consola :9001) + bucket privado "imagenes"
```

y en el `.env` poné `STORAGE_DRIVER=s3` con los valores de MinIO que están comentados en `.env.example`.

**Crear un admin:** no hay endpoint para eso a propósito. Registrá el usuario y después:

```bash
pnpm --filter @app/api admin:promote usuario@ejemplo.com
```

**Tests:** usan una base aparte (`TEST_DATABASE_URL`, tiene que terminar en `_test`) que se
borra y se recrea en cada corrida. Necesitan Postgres levantado.

## Scripts útiles

| Comando           | Qué hace                                         |
| ----------------- | ------------------------------------------------ |
| `pnpm dev`        | API y web en modo desarrollo                     |
| `pnpm build`      | Compila todo                                     |
| `pnpm test`       | Corre los tests                                  |
| `pnpm lint`       | ESLint (TypeScript estricto con reglas de tipos) |
| `pnpm typecheck`  | Chequeo de tipos de todos los paquetes           |
| `pnpm format`     | Formatea con Prettier                            |
| `pnpm check`      | lint + formato + tipos + tests (antes de un PR)  |
| `pnpm db:migrate` | Crea/aplica migraciones de Prisma                |
| `pnpm db:studio`  | Abre Prisma Studio para ver los datos            |

## Autenticación y roles

| Endpoint                             | Qué hace                                         | Límite                                       |
| ------------------------------------ | ------------------------------------------------ | -------------------------------------------- |
| `GET /api/auth/csrf`                 | Devuelve el token CSRF                           |                                              |
| `GET /api/auth/me`                   | Usuario actual o `null`                          |                                              |
| `POST /api/auth/register`            | Crea la cuenta y envía el email de verificación  | 5/hora por IP                                |
| `POST /api/auth/login`               | Inicia sesión (cookie)                           | 20/15 min por IP y 5 fallos/15 min por email |
| `POST /api/auth/logout`              | Cierra la sesión                                 |                                              |
| `POST /api/auth/verify-email`        | Confirma el email con el token del enlace        | 10/15 min por IP                             |
| `POST /api/auth/resend-verification` | Reenvía el email de verificación                 | 3/hora por usuario                           |
| `POST /api/auth/forgot-password`     | Envía el enlace para restablecer la contraseña   | 5/15 min por IP                              |
| `POST /api/auth/reset-password`      | Cambia la contraseña y cierra todas las sesiones | 10/15 min por IP                             |
| `POST /api/creator/activate`         | Activa el perfil de creador (email confirmado)   |                                              |

Cómo está protegido:

- **Contraseñas** con argon2id. El login tarda lo mismo exista o no el email, y el error es el mismo.
- **Sesión** en cookie `httpOnly`, `SameSite=Lax` y `Secure` en producción (con prefijo `__Host-`).
  En la base se guarda solo el hash SHA-256 del token. Dura 30 días y se renueva sola con el uso.
- **CSRF:** todo `POST/PUT/PATCH/DELETE` necesita la cabecera `X-CSRF-Token` (el frontend la
  agrega solo). Los webhooks de pago (`/api/webhooks/*`) quedan exentos porque se verifican por firma.
- **Tokens de email** de un solo uso, guardados como hash: verificación (24 h) y recuperación (1 h).
- **Sin enumeración de cuentas:** registro y "olvidé mi contraseña" responden igual exista o no el email.
- **Roles:** middlewares `requireAuth`, `requireVerifiedEmail`, `requireRole('ADMIN')` y
  `requireCreator` en `apps/api/src/middlewares/auth-guards.ts`.

## Creadores e imágenes

| Endpoint                                  | Qué hace                                                          | Límite              |
| ----------------------------------------- | ----------------------------------------------------------------- | ------------------- |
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

Pantallas (provisorias, el diseño final es la etapa 6): `/creador` (panel) y `/c/:handle` (perfil público).

Cómo se protege el original:

- **Bucket privado.** Ninguna imagen tiene URL pública: todo se entrega con URLs firmadas que
  vencen (originales en 2 min, vistas previas en 5 min; configurable entre 2 y 5).
- **La API pública nunca devuelve la clave del original.** Solo miniatura (480 px) y vista previa.
  Si la imagen es de pago, ambas son más chicas (960 px) y llevan marca de agua o desenfoque
  (`PREVIEW_STYLE`). Al pasar una imagen de gratis a pago se regeneran con la protección.
- **El original solo sale** por `GET /api/images/:id/original`, y solo si la imagen es gratis,
  quien pide es su creador o ya la desbloqueó (`apps/api/src/modules/images/image-access.ts`).
- **Subidas:** se mira el tipo real del archivo (bytes, no la extensión), solo JPG/PNG/WebP,
  tamaño máximo `MAX_UPLOAD_MB`, límite de píxeles contra "bombas" de descompresión, y se
  re-codifica la imagen sin metadatos (se borran EXIF y GPS).
- Imágenes ocultas: no aparecen en público, pero quien ya pagó las sigue pudiendo abrir.

## Reglas de integridad en la base de datos

Además de la validación en la API, Postgres rechaza estados inválidos
(ver el final de `apps/api/prisma/migrations/*_init/migration.sql`):

- `wallets.balance_coins >= 0`: el saldo nunca es negativo.
- `coin_transactions` es **inmutable**: un trigger bloquea `UPDATE`, `DELETE` y `TRUNCATE`.
  Los errores se corrigen con un movimiento nuevo (`REFUND` o `ADJUSTMENT`).
- El signo de cada movimiento coincide con su tipo (un gasto siempre es negativo, una compra positiva).
- Un `ADJUSTMENT` exige el admin que lo hizo y una nota.
- Imagen gratis ⇒ sin precio; imagen de pago ⇒ precio entero > 0. Solo JPG, PNG y WebP.
- `unlocks` es único por `(user_id, image_id)` y `coin_purchases.provider_payment_id` es único:
  no se cobra ni se acredita dos veces.
- Emails en minúsculas; coins y montos siempre enteros.

## Decisiones pendientes del cliente

- Pasarela de pago: Mercado Pago o Stripe (`PAYMENT_PROVIDER`).
- Porcentaje de comisión de la plataforma (`PLATFORM_FEE_PERCENT`).
- Retiros de creadores (`PAYOUT`): si existen, cómo y con qué mínimos.
- Límites de precio por imagen (`PRICE_MIN_COINS`/`PRICE_MAX_COINS`) y tamaño máximo de subida (`MAX_UPLOAD_MB`).
- Vista previa de pago con marca de agua o desenfocada (`PREVIEW_STYLE`).
- Paquetes de coins y sus precios.
- Proveedor de emails en producción (Resend, Amazon SES, etc.): solo hace falta configurar SMTP.

## Pendientes técnicos

- Rate limiting en memoria: con más de una instancia de la API hace falta Redis o Postgres (etapa 7).
- Limpieza periódica de sesiones y tokens vencidos (hoy se borran al usarse o al iniciar sesión).
- Cambiar contraseña estando logueado y cerrar las otras sesiones desde "Mi cuenta".
- Las vistas previas se firman en cada pedido: con mucho tráfico conviene cachearlas o servirlas
  por CDN con URLs firmadas de Cloudflare (etapa 7).
- Cambiar `PREVIEW_STYLE` no regenera las imágenes ya subidas (haría falta un script).
- El admin todavía no puede ver originales para moderar (etapa 7).
- Las imágenes de MinIO en `docker-compose.yml` no se pudieron verificar desde el entorno de desarrollo.
