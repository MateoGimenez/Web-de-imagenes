#!/bin/sh
# Hace UNA copia de la base: pg_dump → comprueba que se pueda leer → la sube al bucket
# → borra las copias viejas → avisa al monitor (si hay BACKUP_PING_URL).
#   docker compose -f docker-compose.prod.yml exec backup backup-now
# shellcheck source=common.sh
. /usr/local/lib/backup/common.sh

ping() {
  [ -n "${BACKUP_PING_URL:-}" ] || return 0
  wget -q -T 10 -O /dev/null "${BACKUP_PING_URL}$1" || log "No se pudo avisar al monitor"
}

fail() {
  log "ERROR: $*"
  ping /fail
  exit 1
}

mkdir -p "$BACKUP_DIR"
name="${PREFIX}-$(date -u +%Y%m%d-%H%M%S).dump"
tmp="$BACKUP_DIR/.${name}.tmp"
trap 'rm -f "$tmp"' EXIT

log "Copia de seguridad: $name"
# Formato "custom": comprimido y se restaura con pg_restore (permite --clean).
pg_dump --format=custom --no-owner --no-privileges --file="$tmp" || fail "falló pg_dump"
# Si el archivo no se puede leer, no sirve como copia.
pg_restore --list "$tmp" > /dev/null || fail "la copia está dañada"
mv "$tmp" "$BACKUP_DIR/$name"
log "Guardada en el disco ($(du -h "$BACKUP_DIR/$name" | cut -f1))"

if remote_enabled; then
  rclone copyto "$BACKUP_DIR/$name" "$REMOTE/$name" --s3-no-check-bucket || fail "no se pudo subir al bucket"
  log "Subida al bucket ${BACKUP_S3_BUCKET}"
  rclone delete "$REMOTE" --min-age "${BACKUP_REMOTE_KEEP_DAYS}d" --include "${PREFIX}-*.dump" \
    || log "No se pudieron borrar copias viejas del bucket"
else
  log "AVISO: sin BACKUP_S3_BUCKET la copia queda solo en este servidor (si se pierde el disco, se pierde)."
fi

# Copias locales viejas (las del bucket duran más).
find "$BACKUP_DIR" -name "${PREFIX}-*.dump" -type f -mtime "+${BACKUP_KEEP_DAYS}" -delete
ping ""
log "Listo"
