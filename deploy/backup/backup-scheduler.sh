#!/bin/sh
# Proceso del contenedor "backup": hace una copia por día a la hora BACKUP_HOUR (UTC).
# Si una copia falla lo registra (y avisa al monitor) pero sigue programando las siguientes.
# shellcheck source=common.sh
. /usr/local/lib/backup/common.sh

BACKUP_HOUR="${BACKUP_HOUR:-3}"
case "$BACKUP_HOUR" in
  [0-9] | 1[0-9] | 2[0-3]) ;;
  *) log "BACKUP_HOUR tiene que ser una hora entre 0 y 23 (UTC)"; exit 1 ;;
esac

if ! remote_enabled; then
  log "AVISO: falta BACKUP_S3_BUCKET; las copias quedan solo en el disco de este servidor."
fi

trap 'log "Cerrando"; exit 0' TERM INT

while true; do
  now=$(( $(date -u +%s) % 86400 ))
  delay=$(( (BACKUP_HOUR * 3600 - now + 86400) % 86400 ))
  [ "$delay" -eq 0 ] && delay=86400
  log "Próxima copia en $(( delay / 3600 ))h $(( delay % 3600 / 60 ))m (a las ${BACKUP_HOUR}:00 UTC)"
  # sleep en segundo plano + wait: así `docker stop` corta la espera al instante.
  sleep "$delay" &
  wait $!
  backup-now || log "La copia falló; se reintenta mañana"
done
