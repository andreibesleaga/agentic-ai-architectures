# Ch16 §16.7.5 — multi-stage Docker build for the orchestrator.
# bun build, oven/bun runtime — keeps the image small (~120MB) and the bun
# TypeScript native loader means no separate compile step at build time.

FROM oven/bun:1.3 AS builder
WORKDIR /app
COPY package.json bun.lock* tsconfig.json ./
RUN bun install --frozen-lockfile || bun install
COPY src ./src
COPY mcp-server ./mcp-server

# Smoke-typecheck so a Dockerfile bug surfaces at build time, not at runtime.
RUN bun tsc --noEmit

# Runtime layer — only what the orchestrator needs.
FROM oven/bun:1.3-slim
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/src ./src
COPY --from=builder /app/mcp-server ./mcp-server
COPY package.json ./
USER bun
ENTRYPOINT ["bun", "run", "src/index.ts"]
