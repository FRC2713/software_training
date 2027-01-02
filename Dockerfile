# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS builder
WORKDIR /app/site
COPY site/package.json site/package-lock.json ./
RUN npm ci
WORKDIR /app
COPY lessons ./lessons
COPY server/parse-lessons.mjs ./server/parse-lessons.mjs
COPY site ./site
WORKDIR /app/site
RUN npm run build

FROM node:24-bookworm-slim AS server-deps
# npm needs Git to fetch hawk-kit. The runtime image below doesn't include it.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-bookworm-slim AS runner
WORKDIR /app
ARG APP_REVISION=development
ENV APP_REVISION=${APP_REVISION}
LABEL org.opencontainers.image.revision=${APP_REVISION}
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0
RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs hawklearn \
  && mkdir -p /data \
  && chown hawklearn:nodejs /data
COPY --from=builder --chown=hawklearn:nodejs /app/site/dist ./site/dist
COPY --from=server-deps --chown=hawklearn:nodejs /app/node_modules ./node_modules
COPY --chown=hawklearn:nodejs package.json server.mjs ./
COPY --chown=hawklearn:nodejs server ./server
# The MCP server reads lessons at run time; the site bundles its own copy.
COPY --chown=hawklearn:nodejs lessons ./lessons
COPY --chown=hawklearn:nodejs .hawk ./.hawk
COPY --chown=hawklearn:nodejs scripts/deploy-check.mjs ./scripts/deploy-check.mjs
USER hawklearn
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]
