// Vendor server — implements the four A2A v1.0 primitives over plain HTTP.
// No SDK, no framework. node:http + crypto.randomUUID() only.

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { summarizeInventory } from "./llm.js";
import type {
  AgentCard,
  Artifact,
  DataPart,
  JsonRpcRequest,
  Message,
  StreamEvent,
} from "./types.js";

function buildAgentCard(baseUrl: string): AgentCard {
  return {
    name: "Vendor Inventory Agent",
    description: "Reports stock levels and lead times for SKUs in our catalog.",
    protocolVersion: "1.0.0",
    url: `${baseUrl}/a2a`,
    capabilities: { streaming: true, pushNotifications: false },
    skills: [
      {
        id: "inventory_check",
        name: "Inventory Check",
        description: "Look up stock and lead time for a productId.",
        tags: ["inventory", "supply-chain"],
        inputModes: ["text"],
        outputModes: ["text", "data"],
      },
    ],
    additionalInterfaces: [{ url: `${baseUrl}/a2a`, transport: "JSONRPC" }],
  };
}

async function runInventoryExecutor(message: Message): Promise<Artifact> {
  const dataPart = message.parts.find((p): p is DataPart => p.kind === "data");
  const productId = (dataPart?.data.productId as string | undefined) ?? "UNKNOWN";

  // Deterministic structured facts. Production would query a DB or MCP tool here.
  const facts = { productId, inStock: 42, leadTimeDays: 3 };
  const text = await summarizeInventory(facts);

  return {
    name: "inventory-status",
    parts: [
      { kind: "text", text },
      { kind: "data", data: facts },
    ],
  };
}

const MAX_BODY_BYTES = 1_048_576; // 1 MiB: a JSON-RPC request is small.

class BodyTooLargeError extends Error {}

// Reads the request body, but never buffers more than MAX_BODY_BYTES. A declared
// Content-Length over the cap is refused before any byte is read.
function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers["content-length"] ?? 0);
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = declared > MAX_BODY_BYTES;
    if (tooLarge) reject(new BodyTooLargeError());
    req.on("data", (c: Buffer) => {
      if (tooLarge) return; // discard: nothing past the cap is kept
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        reject(new BodyTooLargeError());
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function writeSseEvent(res: ServerResponse, event: StreamEvent): void {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

// Constant-time comparison; lengths are compared first because timingSafeEqual needs equal lengths.
function tokenMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function authorized(req: IncomingMessage, expectedToken: string): boolean {
  const header = req.headers["authorization"];
  if (typeof header !== "string") return false;
  const [scheme, token] = header.split(" ");
  return scheme === "Bearer" && token !== undefined && tokenMatches(token, expectedToken);
}

export interface VendorOptions {
  port: number;
  bearerToken: string;
  host?: string;
}

export interface VendorHandle {
  port: number;
  baseUrl: string;
  close: () => Promise<void>;
}

export function startVendor(opts: VendorOptions): Promise<VendorHandle> {
  const host = opts.host ?? "127.0.0.1";

  const server = createServer(async (req, res) => {
    try {
      // 1. Public Agent Card discovery — no auth.
      if (req.method === "GET" && req.url === "/.well-known/agent-card.json") {
        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : opts.port;
        const baseUrl = `http://${host}:${port}`;
        sendJson(res, 200, buildAgentCard(baseUrl));
        return;
      }

      // 2. JSON-RPC entry point — bearer-gated.
      if (req.method === "POST" && req.url === "/a2a") {
        if (!authorized(req, opts.bearerToken)) {
          sendJson(res, 401, { error: "unauthorized" });
          return;
        }
        let raw: string;
        try {
          raw = await readBody(req);
        } catch (err) {
          if (!(err instanceof BodyTooLargeError)) throw err;
          res.setHeader("connection", "close");
          sendJson(res, 413, { error: "payload too large" });
          return;
        }
        let rpc: JsonRpcRequest;
        try {
          rpc = JSON.parse(raw) as JsonRpcRequest;
        } catch {
          sendJson(res, 400, { error: "invalid json" });
          return;
        }

        const taskId = randomUUID(); // §11.5: server-generated task ID.

        if (rpc.method === "message/send") {
          const artifact = await runInventoryExecutor(rpc.params.message);
          sendJson(res, 200, {
            jsonrpc: "2.0",
            id: rpc.id,
            result: { id: taskId, status: { state: "completed" }, artifact },
          });
          return;
        }

        if (rpc.method === "message/stream") {
          res.writeHead(200, {
            "content-type": "text/event-stream",
            "cache-control": "no-cache",
            connection: "keep-alive",
          });
          writeSseEvent(res, { kind: "status-update", taskId, status: { state: "working" } });
          const artifact = await runInventoryExecutor(rpc.params.message);
          writeSseEvent(res, { kind: "artifact-update", taskId, artifact });
          writeSseEvent(res, { kind: "status-update", taskId, status: { state: "completed" } });
          res.end();
          return;
        }

        sendJson(res, 400, {
          jsonrpc: "2.0",
          id: rpc.id,
          error: { code: -32601, message: "method not found" },
        });
        return;
      }

      res.writeHead(404);
      res.end();
    } catch (err) {
      console.error("Vendor request failed:", err); // detail stays in the local log
      sendJson(res, 500, { error: "internal error" });
    }
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port, host, () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : opts.port;
      resolve({
        port,
        baseUrl: `http://${host}:${port}`,
        close: () =>
          new Promise<void>((res2, rej2) =>
            server.close((err) => (err ? rej2(err) : res2()))
          ),
      });
    });
  });
}

// CLI bootstrap.
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const port = Number(process.env.VENDOR_PORT ?? 8080);
  const bearerToken = process.env.VENDOR_BEARER_TOKEN ?? "dev-token";
  startVendor({ port, bearerToken })
    .then((handle) => {
      console.log(`Vendor agent listening on ${handle.baseUrl}`);
      console.log(`Agent Card: ${handle.baseUrl}/.well-known/agent-card.json`);
    })
    .catch((err) => {
      console.error("Vendor failed to start:", err);
      process.exit(1);
    });
}
