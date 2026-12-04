# syntax=docker/dockerfile:1

# ── Сборка: nuxt generate → статический SPA в .output/public ────────────────
FROM node:22-alpine AS build
WORKDIR /app
ENV NUXT_TELEMETRY_DISABLED=1 \
    CI=true

# Сначала только манифесты зависимостей — слой кэшируется, пока они не менялись.
# postinstall (nuxt prepare) нужны исходники, поэтому скрипты отключены здесь
# и отработают в `npm run generate`.
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

COPY . .
RUN npm run generate

# ── Раздача: nginx без root, порт 8080 ──────────────────────────────────────
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/.output/public /usr/share/nginx/html

EXPOSE 8080
