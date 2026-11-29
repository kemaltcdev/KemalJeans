# Backup runner: PostgreSQL client tools plus age (https://age-encryption.org) to encrypt
# backups with the owner's public key. The server can lock a backup but never open one.
FROM postgres:19-alpine
RUN apk add --no-cache age
