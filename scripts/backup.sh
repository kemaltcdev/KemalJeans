#!/bin/sh
# Daily backup of the shop: database (pg_dump, custom format) and uploaded photos.
# Runs inside the `backup` service (compose.yaml); files land in ./backups on the server.
# Keeps BACKUP_KEEP_DAYS days (default 14). Copy ./backups off the server too (see README).
#
# Encryption: with BACKUP_AGE_RECIPIENT set (an age public key, "age1..."), every file is
# encrypted for that key and ends in .age. Only the matching private key, kept OFF the
# server, can open it (scripts/restore.sh). Without the key, backups stay readable and
# every run says so in the log.
set -eu
OUT=/backups
KEEP="${BACKUP_KEEP_DAYS:-14}"
R="${BACKUP_AGE_RECIPIENT:-}"
mkdir -p "$OUT"
umask 077

run() {
  stamp=$(date +%Y-%m-%d_%H%M)
  if [ -n "$R" ]; then
    db="$OUT/baza_$stamp.dump.age"
    pg_dump --format=custom --no-owner "$DATABASE_URL" | age -r "$R" -o "$db.part"
    mv "$db.part" "$db"
    if [ -d /uploads ]; then
      tar -czf - -C /uploads . | age -r "$R" -o "$OUT/slike_$stamp.tar.gz.age.part"
      mv "$OUT/slike_$stamp.tar.gz.age.part" "$OUT/slike_$stamp.tar.gz.age"
    fi
  else
    echo "[backup] UPOZORENJE: backup nije šifrovan (postavite BACKUP_AGE_RECIPIENT, vidi SECURITY.md)" >&2
    db="$OUT/baza_$stamp.dump"
    pg_dump --format=custom --no-owner --file="$db.part" "$DATABASE_URL"
    mv "$db.part" "$db"
    if [ -d /uploads ]; then
      tar -czf "$OUT/slike_$stamp.tar.gz.part" -C /uploads .
      mv "$OUT/slike_$stamp.tar.gz.part" "$OUT/slike_$stamp.tar.gz"
    fi
  fi
  find "$OUT" \( -name 'baza_*.dump' -o -name 'baza_*.dump.age' -o -name 'slike_*.tar.gz' -o -name 'slike_*.tar.gz.age' \) -mtime +"$KEEP" -delete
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
