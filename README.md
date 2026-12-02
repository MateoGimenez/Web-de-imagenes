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
- Docker (para Postgres)

## Puesta en marcha

```bash
cp .env.example .env      # revisá los valores
pnpm install              # también genera el cliente de Prisma
pnpm db:up                # levanta Postgres en Docker
pnpm db:migrate           # aplica las migraciones
pnpm dev                  # API en :4000 y web en :5173
```

Abrí http://localhost:5173: la página de inicio muestra si la API y la base de datos están conectadas.
En desarrollo, Vite redirige `/api/*` a la API, así web y API comparten origen (necesario para la cookie de sesión).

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
- Límites de precio por imagen y tamaño máximo de subida.
- Paquetes de coins y sus precios.
