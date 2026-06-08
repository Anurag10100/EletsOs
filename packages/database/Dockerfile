# syntax=docker/dockerfile:1
FROM node:20-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/api-server/package.json ./packages/api-server/package.json
COPY packages/client-app/package.json ./packages/client-app/package.json
COPY packages/database/package.json ./packages/database/package.json
COPY packages/integration-worker/package.json ./packages/integration-worker/package.json
RUN npm ci

FROM base AS runtime
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/database ./packages/database
WORKDIR /app/packages/database
# Apply migrations (postgres + neo4j) then seed roles/admin/topics.
CMD ["sh", "-c", "npx tsx src/migrate.ts && npx tsx src/seed.ts"]
