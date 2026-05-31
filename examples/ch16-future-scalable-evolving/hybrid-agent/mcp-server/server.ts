/**
 * Ch16 §16.7.7 — minimal MCP server, SQLite-backed.
 *
 * Quoted shape from the manuscript (one Zod-validated tool: `query_orders`).
 * Transport: Streamable HTTP per the latest MCP spec.
 *
 * Implementation follows the SDK's official stateless example
 * (`simpleStatelessStreamableHttp.js`): a fresh `McpServer` + transport
 * pair is built per HTTP request so independent clients (the in-cluster
 * probe, Tier-2 live test, orchestrator Job pods, Tier-1 unit tests) can
 * all hit the same URL without session-id juggling.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { openDatabase, seedIfEmpty } from "./seed.ts";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";

const PORT = Number(process.env.MCP_PORT ?? "8080");
const HOST = process.env.MCP_HOST ?? "0.0.0.0";

const db = openDatabase();
const { inserted } = seedIfEmpty(db);
if (inserted > 0) {
  process.stderr.write(`[mcp] seeded ${inserted} orders\n`);
}

function getServer(): McpServer {
  const server = new McpServer({ name: "edge-data", version: "1.0.0" });

  server.registerTool(
    "query_orders",
    {
      title: "Query orders",
      description: "Return up to `limit` orders for a customer by UUID.",
      inputSchema: {
        customerId: z.string().uuid(),
        limit: z.number().int().min(1).max(50),
      },
    },
    async ({ customerId, limit }) => {
      const rows = db
        .prepare(
          "SELECT id, status, total FROM orders WHERE customer_id = ? ORDER BY id LIMIT ?",
        )
        .all(customerId, limit);
      return {
        content: [{ type: "text", text: JSON.stringify({ rows }) }],
      };
    },
  );

  return server;
}

const httpServer = createServer(
  async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== "POST") {
      res.statusCode = 405;
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          error: { code: -32000, message: "Method not allowed." },
          id: null,
        }),
      );
      return;
    }

    let body: unknown = undefined;
    try {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const raw = Buffer.concat(chunks).toString("utf-8");
      body = raw ? JSON.parse(raw) : undefined;
    } catch (err) {
      process.stderr.write(`[mcp] bad body: ${String(err)}\n`);
      if (!res.headersSent) {
        res.statusCode = 400;
        res.setHeader("content-type", "application/json");
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            error: { code: -32700, message: "Parse error" },
            id: null,
          }),
        );
      }
      return;
    }

    const server = getServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    res.on("close", () => {
      transport.close().catch(() => undefined);
      server.close().catch(() => undefined);
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (err) {
      process.stderr.write(`[mcp] error: ${String(err)}\n`);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("content-type", "application/json");
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            error: { code: -32603, message: "Internal server error" },
            id: null,
          }),
        );
      }
    }
  },
);

httpServer.listen(PORT, HOST, () => {
  process.stderr.write(`[mcp] listening on http://${HOST}:${PORT}\n`);
});

const shutdown = async () => {
  process.stderr.write("[mcp] shutting down\n");
  try {
    httpServer.close();
    db.close();
  } catch {
    // best-effort
  }
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
