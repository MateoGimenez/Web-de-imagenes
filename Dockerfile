# syntax=docker/dockerfile:1
#
# Imágenes de producción. Una sola receta con cuatro destinos:
#   docker build --target api   -t imagenes-api .    → la API (node dist/server.js)
#   docker build --target web   -t imagenes-web .    → la web estática + proxy /api (Caddy, HTTPS)
#   docker build --target tools -t imagenes-tools .  → migraciones y scripts (admin:promote, etc.)
#   docker build --target backup -t imagenes-backup . → copias diarias de Postgres a un bucket
# Ver la sección "Deploy" del README.

ARG NODE_IMAGE=node:22-bookworm-slim
# Misma versión mayor que la base de producción: pg_dump no puede copiar un Postgres más nuevo.
ARG POSTGRES_IMAGE=postgres:16-alpine

# ---------- Dependencias y build (no se publica) ----------
FROM ${NODE_IMAGE} AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /repo

# Primero solo el lockfile: la descarga de paquetes queda en caché mientras no cambie.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm fetch

COPY . .
# `prisma generate` (postinstall) no se conecta a la base, pero prisma.config.ts exige la variable.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    DATABASE_URL=postgresql://build@localhost/build pnpm install --frozen-lockfile --offline

# Límite de subida que muestra la web (tiene que coincidir con MAX_UPLOAD_MB de la API).
ARG MAX_UPLOAD_MB=20
ARG VITE_BRAND_NAME
ENV MAX_UPLOAD_MB=${MAX_UPLOAD_MB} VITE_BRAND_NAME=${VITE_BRAND_NAME}
RUN pnpm --filter @app/api build && pnpm --filter @app/web build

# Carpeta de la API solo con dependencias de producción (sin las de desarrollo).
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter @app/api deploy --prod --legacy --ignore-scripts /out/api \
    && cp -r apps/api/dist /out/api/dist

# Los source maps de la web van a la imagen de la API (privados), nunca a la web pública.
RUN mkdir -p /out/api/web-sourcemaps \
    && find apps/web/dist -name '*.map' -exec mv -t /out/api/web-sourcemaps {} + \
    && test -z "$(find apps/web/dist -name '*.map')"

# ---------- Herramientas: migraciones y scripts de administración ----------
FROM build AS tools
WORKDIR /repo/apps/api
ENV NODE_ENV=production
# Por defecto aplica las migraciones pendientes y termina.
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

# ---------- API ----------
FROM ${NODE_IMAGE} AS api
# El commit desplegado: Sentry lo muestra en cada error (lo completa el CI).
ARG APP_RELEASE
ENV NODE_ENV=production API_PORT=4000 APP_RELEASE=${APP_RELEASE} \
    WEB_SOURCEMAPS_DIR=/app/web-sourcemaps
WORKDIR /app
COPY --from=build --chown=node:node /out/api ./
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.API_PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--enable-source-maps", "dist/server.js"]

# ---------- Web (Caddy: archivos estáticos, proxy a la API y HTTPS automático) ----------
FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/web/dist /srv

# ---------- Copias de seguridad de Postgres (pg_dump diario + rclone al bucket) ----------
FROM ${POSTGRES_IMAGE} AS backup
# rclone sube las copias a cualquier bucket S3 (R2, S3, B2…). Binario de su imagen oficial.
COPY --from=rclone/rclone:1.76 /usr/local/bin/rclone /usr/local/bin/rclone
COPY deploy/backup/common.sh /usr/local/lib/backup/common.sh
COPY deploy/backup/backup-now.sh /usr/local/bin/backup-now
COPY deploy/backup/restore.sh /usr/local/bin/restore
COPY deploy/backup/backup-scheduler.sh /usr/local/bin/backup-scheduler
RUN mkdir -p /backups && chown postgres:postgres /backups
USER postgres
ENV BACKUP_DIR=/backups
VOLUME /backups
CMD ["backup-scheduler"]
