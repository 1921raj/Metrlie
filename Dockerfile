# Stage 1: Build the React (Vite + Tailwind) frontend bundle
FROM node:22-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY client ./client
COPY shared ./shared
RUN npm run build

# Stage 2: Minimal Node.js production runtime serving dist/client + API + OG/PDF
FROM node:22-slim AS runner

WORKDIR /app

# Install DejaVu fonts for @resvg/resvg-js OG PNG rendering and curl for healthchecks
RUN apt-get update \
  && apt-get install -y --no-install-recommends fonts-dejavu-core curl \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=3001

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist/client ./dist/client
COPY server ./server
COPY shared ./shared
COPY db ./db

RUN mkdir -p /app/.data && chown -R node:node /app
USER node

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://localhost:3001/api/health || exit 1

CMD ["node", "server/index.js"]
