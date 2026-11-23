#!/bin/sh
# Daily backup of the shop: database (pg_dump, custom format) and uploaded photos.
# Runs inside the `backup` service (compose.yaml); files land in ./backups on the server.
# Keeps BACKUP_KEEP_DAYS days (default 14). Copy ./backups off the server too (see README).
set -eu
OUT=/backups
KEEP="${BACKUP_KEEP_DAYS:-14}"
mkdir -p "$OUT"

run() {
  stamp=$(date +%Y-%m-%d_%H%M)
  db="$OUT/baza_$stamp.dump"
  pg_dump --format=custom --no-owner --file="$db.part" "$DATABASE_URL"
  mv "$db.part" "$db"
  if [ -d /uploads ]; then
    tar -czf "$OUT/slike_$stamp.tar.gz.part" -C /uploads .
    mv "$OUT/slike_$stamp.tar.gz.part" "$OUT/slike_$stamp.tar.gz"
  fi
  find "$OUT" -name 'baza_*.dump' -mtime +"$KEEP" -delete
  find "$OUT" -name 'slike_*.tar.gz' -mtime +"$KEEP" -delete
  echo "[backup] $(date -Iseconds) ok: $(basename "$db")"
}

if [ "${1:-}" = "--once" ]; then
  run
  exit 0
fi
while true; do
  run || echo "[backup] $(date -Iseconds) NIJE USPJELO" >&2
  sleep 86400
done
