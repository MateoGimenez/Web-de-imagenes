#!/bin/sh
# Configuración compartida por los scripts de copias de seguridad.
# La conexión a Postgres sale de PGHOST, PGUSER, PGPASSWORD y PGDATABASE (las lee pg_dump solo).
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
# Copias que se guardan en el disco del servidor y en el bucket, en días.
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-7}"
BACKUP_REMOTE_KEEP_DAYS="${BACKUP_REMOTE_KEEP_DAYS:-30}"
# Usadas por los scripts que cargan este archivo.
# shellcheck disable=SC2034
PREFIX="${PGDATABASE:-imagenes}"

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }

# El bucket de copias (otro bucket, NO el de las fotos) se configura con BACKUP_S3_*.
# rclone lee su configuración de variables RCLONE_CONFIG_<REMOTO>_<OPCIÓN>.
# Sin archivo de configuración: todo sale de las variables (y rclone no avisa que falta).
export RCLONE_CONFIG=/dev/null

remote_enabled() { [ -n "${BACKUP_S3_BUCKET:-}" ]; }

if remote_enabled; then
  : "${BACKUP_S3_ENDPOINT:?Falta BACKUP_S3_ENDPOINT}"
  : "${BACKUP_S3_ACCESS_KEY_ID:?Falta BACKUP_S3_ACCESS_KEY_ID}"
  : "${BACKUP_S3_SECRET_ACCESS_KEY:?Falta BACKUP_S3_SECRET_ACCESS_KEY}"
  export RCLONE_CONFIG_REMOTO_TYPE=s3
  export RCLONE_CONFIG_REMOTO_PROVIDER="${BACKUP_S3_PROVIDER:-Cloudflare}"
  export RCLONE_CONFIG_REMOTO_ENDPOINT="$BACKUP_S3_ENDPOINT"
  export RCLONE_CONFIG_REMOTO_REGION="${BACKUP_S3_REGION:-auto}"
  export RCLONE_CONFIG_REMOTO_ACCESS_KEY_ID="$BACKUP_S3_ACCESS_KEY_ID"
  export RCLONE_CONFIG_REMOTO_SECRET_ACCESS_KEY="$BACKUP_S3_SECRET_ACCESS_KEY"
  # Las claves de R2 limitadas a un bucket no pueden crear buckets: no intentarlo.
  export RCLONE_CONFIG_REMOTO_NO_CHECK_BUCKET=true
  # shellcheck disable=SC2034
  REMOTE="remoto:${BACKUP_S3_BUCKET}/postgres"
fi
