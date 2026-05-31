# MCP server image — small, single-purpose. Same bun runtime as the
# orchestrator so the developer only learns one container shape.

FROM oven/bun:1.3 AS builder
WORKDIR /app
COPY package.json bun.lock* tsconfig.json ./
RUN bun install --frozen-lockfile || bun install
COPY src ./src
COPY mcp-server ./mcp-server
RUN bun tsc --noEmit

FROM oven/bun:1.3-slim
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/mcp-server ./mcp-server
COPY package.json ./
ENV MCP_PORT=8080
ENV MCP_HOST=0.0.0.0
ENV MCP_DB_DIR=/data
RUN mkdir -p /data && chown -R bun:bun /data
USER bun
EXPOSE 8080
ENTRYPOINT ["bun", "run", "mcp-server/server.ts"]
