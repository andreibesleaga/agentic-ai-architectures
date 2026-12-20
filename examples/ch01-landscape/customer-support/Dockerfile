FROM node:22-alpine AS base

# Install pnpm
# The corepack cache sits outside /root so the non-root user at the end can use it.
ENV COREPACK_HOME=/opt/corepack
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# --- Dependencies ---
FROM base AS deps
# better-sqlite3 13.x publishes no prebuilt binaries, so it compiles from source.
RUN apk add --no-cache python3 make g++
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY apps/web/package.json ./apps/web/
COPY packages/contracts/package.json ./packages/contracts/
COPY packages/entities/package.json ./packages/entities/
COPY packages/use-cases/package.json ./packages/use-cases/
COPY packages/adapters/package.json ./packages/adapters/
COPY packages/infrastructure/package.json ./packages/infrastructure/
RUN pnpm install --frozen-lockfile || pnpm install

# --- Build ---
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/ ./
COPY . .

# Build packages first, then the web app
RUN pnpm --filter @customer-support/contracts build && \
    pnpm --filter @customer-support/entities build && \
    pnpm --filter @customer-support/infrastructure build && \
    pnpm --filter @customer-support/adapters build && \
    pnpm --filter @customer-support/use-cases build && \
    pnpm --filter web build

# Copy SQL files next to compiled JS (tsc doesn't copy non-TS assets)
RUN cp packages/infrastructure/src/database/schema.sql packages/infrastructure/dist/database/ && \
    cp packages/infrastructure/src/database/seed.sql packages/infrastructure/dist/database/

# Seed the database
RUN mkdir -p data && pnpm db:seed

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

EXPOSE 3000

# Run as the unprivileged "node" user that the base image provides.
# Only the folders the app writes to are handed over; the code and dependencies stay root-owned.
RUN chown -R node:node /app/data /app/apps/web/.next /opt/corepack
USER node

CMD ["pnpm", "--filter", "web", "start"]
