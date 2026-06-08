# syntax=docker/dockerfile:1
FROM node:20-alpine AS base
WORKDIR /app

# Install workspace dependencies using the root lockfile for reproducible builds.
FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/api-server/package.json ./packages/api-server/package.json
COPY packages/client-app/package.json ./packages/client-app/package.json
COPY packages/integration-worker/package.json ./packages/integration-worker/package.json
RUN npm ci

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/api-server ./packages/api-server
RUN npm run build --workspace @eletsos/api-server

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/packages/api-server/dist ./packages/api-server/dist
COPY packages/api-server/package.json ./packages/api-server/package.json
EXPOSE 4000
CMD ["node", "packages/api-server/dist/index.js"]
