# NaDoch! app image (plan 8 Task 11). Multi-stage: deps -> build -> runtime on node:22-slim (glibc, preflight N9).
# Build it on the machine that runs it (or with --platform), so better-sqlite3's native module matches the host.
# Secrets never enter the image: BETTER_AUTH_SECRET, APP_URL and the rest come from the environment at run time.

FROM node:22-slim AS deps
WORKDIR /app
# better-sqlite3 is native: prebuilds exist for glibc x64/arm64, the toolchain is the fallback (preflight S21).
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    GAIT_DATA_DIR=/data
# A fixed non-root user. Litestream runs as the same uid (docker-compose.yml) so both can use app.db and its WAL.
RUN groupadd --system --gid 1001 nadoch \
  && useradd --system --uid 1001 --gid nadoch --no-create-home --shell /usr/sbin/nologin nadoch \
  && mkdir -p /data /app/.next/cache \
  && chown nadoch:nadoch /data /app/.next/cache \
  && chmod 700 /data
# The app's files stay root-owned (read-only to the app user); only /data and Next's cache are writable.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# Read from process.cwd() at run time and not traced into the standalone output (preflight S20).
COPY --from=build /app/public ./public
COPY --from=build /app/data ./data
COPY --from=build /app/lib/certificates/fonts ./lib/certificates/fonts
USER nadoch
# app.db (+ WAL), master.key, audio/ (and auth.key only in development). Back up master.key yourself: Litestream
# replicates app.db only (docs/hosting.md).
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/login',{redirect:'manual'}).then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
