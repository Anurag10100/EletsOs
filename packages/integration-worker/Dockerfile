# syntax=docker/dockerfile:1
FROM node:20-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/api-server/package.json ./packages/api-server/package.json
COPY packages/client-app/package.json ./packages/client-app/package.json
COPY packages/integration-worker/package.json ./packages/integration-worker/package.json
RUN npm ci

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/integration-worker ./packages/integration-worker
RUN npm run build --workspace @eletsos/integration-worker

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/packages/integration-worker/dist ./packages/integration-worker/dist
COPY packages/integration-worker/package.json ./packages/integration-worker/package.json
CMD ["node", "packages/integration-worker/dist/index.js"]
