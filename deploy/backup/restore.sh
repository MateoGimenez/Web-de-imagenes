#!/bin/sh
# Restaura una base desde una copia. BORRA los datos de la base de destino y los reemplaza.
#   restore --list [--de <base>]                    muestra las copias (disco y bucket)
#   restore ultima --confirmar                      la copia más nueva (del disco o del bucket)
#   restore <archivo.dump> --confirmar              una copia puntual (del disco o del bucket)
# Opciones:
#   --en <base>  restaura en OTRA base (p. ej. imagenes_prueba). Si no existe, se crea.
#                Sirve para probar una copia sin tocar la base de verdad.
#   --de <base>  busca las copias de otra base (por defecto, las de PGDATABASE).
# Antes de restaurar en la base de verdad, frenar la API:
#   docker compose -f docker-compose.prod.yml stop api
# shellcheck source=common.sh
. /usr/local/lib/backup/common.sh

usage() {
  sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
}

# Nombres de base simples: minúsculas, números y "_" (se usan dentro de comandos SQL).
valid_db_name() { printf '%s' "$1" | grep -Eq '^[a-z_][a-z0-9_]{0,62}$'; }

target=""
confirmed=no
listing=no
dest="$PGDATABASE"
source_db="$PGDATABASE"
while [ $# -gt 0 ]; do
  case "$1" in
    --list) listing=yes ;;
    --confirmar) confirmed=yes ;;
    --en | --de)
      [ $# -ge 2 ] || { echo "Falta el nombre de la base después de $1"; exit 2; }
      if [ "$1" = "--en" ]; then dest="$2"; else source_db="$2"; fi
      shift
      ;;
    -h | --help) usage; exit 0 ;;
    -*) echo "Opción desconocida: $1"; usage; exit 2 ;;
    *)
      [ -z "$target" ] || { echo "Sobra un argumento: $1"; exit 2; }
      target="$1"
      ;;
  esac
  shift
done

for name in "$dest" "$source_db"; do
  valid_db_name "$name" || { echo "Nombre de base inválido: $name (solo a-z, 0-9 y _)"; exit 2; }
done
# Las copias se llaman <base>-<fecha>.dump: se buscan las de la base de origen.
PREFIX="$source_db"

list_local() { find "$BACKUP_DIR" -maxdepth 1 -type f -name "${PREFIX}-*.dump" -exec basename {} \; 2>/dev/null | sort || true; }
list_remote() { remote_enabled && rclone lsf "$REMOTE" --include "${PREFIX}-*.dump" | sort || true; }

if [ "$listing" = yes ] || [ -z "$target" ]; then
  echo "Copias de '$PREFIX' en el disco ($BACKUP_DIR):"; list_local
  remote_enabled && { echo "En el bucket ($(remote_label)):"; list_remote; }
  exit 0
fi

if [ "$confirmed" != yes ]; then
  echo "Esto BORRA los datos actuales de '$dest'. Repetí el comando con --confirmar."
  exit 2
fi

if [ "$target" = "ultima" ]; then
  target=$(list_local | tail -n 1)
  [ -n "$target" ] || target=$(list_remote | tail -n 1)
  [ -n "$target" ] || { log "No hay copias de '$PREFIX'"; exit 1; }
fi
target=$(basename "$target")

if [ ! -f "$BACKUP_DIR/$target" ]; then
  remote_enabled || { log "No existe $BACKUP_DIR/$target"; exit 1; }
  log "Bajando $target del bucket"
  rclone copyto "$REMOTE/$target" "$BACKUP_DIR/$target" \
    || { log "No se pudo bajar la copia (si están cifradas: ¿BACKUP_ENCRYPTION_PASSWORD es la correcta?)"; exit 1; }
fi

# Otra base: si no existe, se crea vacía (la base de verdad ya existe siempre).
if [ "$dest" != "$PGDATABASE" ]; then
  exists=$(psql --dbname="$PGDATABASE" -tAc "SELECT 1 FROM pg_database WHERE datname = '$dest'")
  if [ "$exists" != "1" ]; then
    log "Creando la base $dest"
    createdb --maintenance-db="$PGDATABASE" "$dest"
  fi
fi

log "Restaurando $target en $dest"
# Todo o nada: si algo falla, la base queda como estaba.
pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction \
  --exit-on-error --dbname="$dest" "$BACKUP_DIR/$target"
if [ "$dest" = "$PGDATABASE" ]; then
  log "Restauración terminada. Volver a levantar la API: docker compose -f docker-compose.prod.yml start api"
else
  log "Restauración terminada en $dest. La API sigue usando $PGDATABASE. Para borrarla: dropdb $dest"
fi
