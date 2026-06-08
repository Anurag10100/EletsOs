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
ARG VITE_API_BASE_URL=http://localhost:4000
ARG VITE_WS_URL=ws://localhost:4000/ws
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_WS_URL=$VITE_WS_URL
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY packages/client-app ./packages/client-app
RUN npm run build --workspace @eletsos/client-app

# Static bundle served by nginx (mirrors the CDN deployment model from the blueprint).
FROM nginx:1.27-alpine AS runtime
COPY packages/client-app/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/packages/client-app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
