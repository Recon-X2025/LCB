# Internal V1 edge runtime image. Dependencies are installed from the pnpm workspace lockfile.
FROM node:20-slim AS deps

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates python3 make g++ pkg-config libsecret-1-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

# Copy all workspace manifests so pnpm can resolve the committed lockfile.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
COPY electron-app/package.json ./electron-app/package.json

RUN pnpm install --prod --frozen-lockfile --filter backend...

FROM node:20-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libsecret-1-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=deps --chown=node:node /app/backend/node_modules ./backend/node_modules
COPY --chown=node:node backend/package.json ./backend/package.json
COPY --chown=node:node backend/config.json ./backend/config.json
COPY --chown=node:node backend/src ./backend/src

RUN mkdir -p /app/backend/data/edge/runtime /app/backend/data/kv-storage \
    && chown -R node:node /app/backend/data

WORKDIR /app/backend

ENV NODE_ENV=production
ENV EDGE_RUNTIME=true
ENV MAX_MEMORY_MB=128
ENV MAX_CPU_PERCENT=50
ENV MAX_WORKERS=2

EXPOSE 3001

USER node

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3001/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)}).on('error', () => process.exit(1))"

CMD ["node", "src/index.js"]
