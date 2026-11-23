#!/bin/sh
# Restores the database from a backup made by backup.sh. DESTRUCTIVE: replaces current data.
# Usage (on the server, from the project folder):
#   docker compose --env-file .env.production --profile prod stop app
#   docker compose --env-file .env.production --profile prod run --rm backup /scripts/restore.sh /backups/baza_YYYY-MM-DD_HHMM.dump
#   docker compose --env-file .env.production --profile prod start app
# Photos: tar -xzf backups/slike_....tar.gz into the kj_uploads volume (see README).
set -eu
FILE="${1:?Navedite backup datoteku, npr. /backups/baza_2026-11-23_0300.dump}"
[ -f "$FILE" ] || { echo "Nema datoteke $FILE" >&2; exit 1; }
pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$DATABASE_URL" "$FILE"
echo "[restore] baza vraćena iz $(basename "$FILE")"
