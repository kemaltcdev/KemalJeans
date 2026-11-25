#!/bin/sh
# Restores the database from a backup made by backup.sh. DESTRUCTIVE: replaces current data.
# Usage (on the server, from the project folder):
#   docker compose --env-file .env.production --profile prod stop app
#   docker compose --env-file .env.production --profile prod run --rm backup /scripts/restore.sh /backups/baza_YYYY-MM-DD_HHMM.dump
#   docker compose --env-file .env.production --profile prod start app
# Encrypted backups (.age) need the private key: copy it to the server only for the restore,
# e.g. into ./backups/kljuc.txt, pass BACKUP_AGE_KEY_FILE=/backups/kljuc.txt, and delete it after:
#   docker compose ... run --rm -e BACKUP_AGE_KEY_FILE=/backups/kljuc.txt backup /scripts/restore.sh /backups/baza_....dump.age
# Photos: tar -xzf backups/slike_....tar.gz into the kj_uploads volume (see README);
# encrypted ones first: age -d -i kljuc.txt slike_....tar.gz.age > slike.tar.gz
set -eu
FILE="${1:?Navedite backup datoteku, npr. /backups/baza_2026-11-23_0300.dump}"
[ -f "$FILE" ] || { echo "Nema datoteke $FILE" >&2; exit 1; }
case "$FILE" in
  *.age)
    KEY="${BACKUP_AGE_KEY_FILE:?Šifrovan backup: postavite BACKUP_AGE_KEY_FILE na privatni ključ}"
    age -d -i "$KEY" "$FILE" | pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$DATABASE_URL"
    ;;
  *)
    pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$DATABASE_URL" "$FILE"
    ;;
esac
echo "[restore] baza vraćena iz $(basename "$FILE")"
