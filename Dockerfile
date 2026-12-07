# KEMAL JEANS: production image (Next.js standalone).
#
# The build reads the catalog from PostgreSQL (prerendered pages), so the database must be
# running and migrated before `docker compose --profile prod build`. See README → "Produkcija".

FROM node:25-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:25-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG DATABASE_URL
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ENV DATABASE_URL=$DATABASE_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1
RUN test -n "$DATABASE_URL" || (echo "DATABASE_URL build arg is required (the build reads the catalog)." && exit 1)
RUN npx next build

FROM node:25-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    UPLOAD_DIR=/app/storage/uploads
RUN addgroup -S app && adduser -S app -G app
COPY --from=builder --chown=app:app /app/.next/standalone ./
COPY --from=builder --chown=app:app /app/.next/static ./.next/static
COPY --from=builder --chown=app:app /app/public ./public
# Migrations run on every start, with their own tiny runtime (drizzle-orm and postgres have no dependencies).
COPY --from=builder --chown=app:app /app/drizzle ./migrate/drizzle
COPY --from=builder --chown=app:app /app/node_modules/drizzle-orm ./migrate/node_modules/drizzle-orm
COPY --from=builder --chown=app:app /app/node_modules/postgres ./migrate/node_modules/postgres
COPY --from=builder --chown=app:app /app/scripts/migrate.mjs ./migrate/migrate.mjs
COPY --from=builder --chown=app:app /app/scripts/db-roles.mjs ./migrate/db-roles.mjs
# Writable places on an otherwise read-only filesystem (compose.yaml): uploads and Next's cache.
RUN mkdir -p /app/storage/uploads /app/.next/cache && chown -R app:app /app/storage /app/.next/cache
USER app
EXPOSE 3000
# compose.yaml runs migrations as a separate one-shot service (owner credentials) and starts the
# shop with `node server.js` (limited role); this default keeps a plain `docker run` working.
CMD ["sh", "-c", "node migrate/migrate.mjs && node server.js"]

# Tools image (full source and dependencies) for one-off commands against the production database:
#   docker compose --profile prod-tools run --rm tools npm run admin:create
FROM builder AS tools
CMD ["npm", "run"]
