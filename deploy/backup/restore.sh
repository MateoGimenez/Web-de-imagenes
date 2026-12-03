#!/bin/sh
# Restaura la base desde una copia. BORRA los datos actuales y los reemplaza.
#   restore --list                     muestra las copias (disco y bucket)
#   restore ultima --confirmar         la copia más nueva del disco (o del bucket)
#   restore <archivo.dump> --confirmar una copia puntual (del disco o del bucket)
# Antes de restaurar, frenar la API: docker compose -f docker-compose.prod.yml stop api
# shellcheck source=common.sh
. /usr/local/lib/backup/common.sh

list_local() { find "$BACKUP_DIR" -maxdepth 1 -type f -name "${PREFIX}-*.dump" -exec basename {} \; 2>/dev/null | sort || true; }
list_remote() { remote_enabled && rclone lsf "$REMOTE" --include "${PREFIX}-*.dump" | sort || true; }

if [ "${1:-}" = "--list" ] || [ $# -eq 0 ]; then
  echo "En el disco ($BACKUP_DIR):"; list_local
  remote_enabled && { echo "En el bucket ($(remote_label)):"; list_remote; }
  exit 0
fi

target="$1"
if [ "${2:-}" != "--confirmar" ]; then
  echo "Esto BORRA los datos actuales de '$PGDATABASE'. Repetí el comando con --confirmar."
  exit 2
fi

if [ "$target" = "ultima" ]; then
  target=$(list_local | tail -n 1)
  [ -n "$target" ] || target=$(list_remote | tail -n 1)
  [ -n "$target" ] || { log "No hay copias"; exit 1; }
fi
target=$(basename "$target")

if [ ! -f "$BACKUP_DIR/$target" ]; then
  remote_enabled || { log "No existe $BACKUP_DIR/$target"; exit 1; }
  log "Bajando $target del bucket"
  rclone copyto "$REMOTE/$target" "$BACKUP_DIR/$target" \
    || { log "No se pudo bajar la copia (si están cifradas: ¿BACKUP_ENCRYPTION_PASSWORD es la correcta?)"; exit 1; }
fi

log "Restaurando $target en $PGDATABASE"
# Todo o nada: si algo falla, la base queda como estaba.
pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction \
  --exit-on-error --dbname="$PGDATABASE" "$BACKUP_DIR/$target"
log "Restauración terminada. Volver a levantar la API: docker compose -f docker-compose.prod.yml start api"
