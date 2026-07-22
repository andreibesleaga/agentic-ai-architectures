/**
 * Tier-1 integration: spawn the real MCP server subprocess on a random port,
 * call query_orders via a real HttpMcpClient. No network beyond localhost,
 * no LLM, no Docker, no K8s.
 */
import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { spawn, type Subprocess } from "bun";
import * as fs from "node:fs/promises";
import * as net from "node:net";
import * as path from "node:path";
import * as os from "node:os";
import { HttpMcpClient } from "../src/mcp-client.ts";

let proc: Subprocess | null = null;
let tmpDir: string;
const PORT = 18080 + Math.floor(Math.random() * 1000);
const ENDPOINT = `http://127.0.0.1:${PORT}/mcp`;

function tcpProbe(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = net.createConnection({ host: "127.0.0.1", port }, () => {
      s.end();
      resolve(true);
    });
    s.once("error", () => resolve(false));
    s.setTimeout(500, () => {
      s.destroy();
      resolve(false);
    });
  });
}

async function waitForReady(): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (await tcpProbe(PORT)) return;
    await new Promise((res) => setTimeout(res, 100));
  }
  throw new Error(`MCP server did not start within 20s on port ${PORT}`);
}

beforeAll(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "mcp-test-"));
  proc = spawn(
    [
      process.argv[0] ?? "bun",
      "run",
      path.resolve(import.meta.dir, "../mcp-server/server.ts"),
    ],
    {
      env: {
        ...process.env,
        MCP_PORT: String(PORT),
        MCP_HOST: "127.0.0.1",
        MCP_DB_DIR: tmpDir,
      },
      stdout: "ignore",
      stderr: "ignore",
    },
  );
  await waitForReady();
}, 30_000);

afterAll(async () => {
  if (proc && !proc.killed) {
    proc.kill();
    try {
      await proc.exited;
    } catch {
      // ignore
    }
  }
  await fs.rm(tmpDir, { recursive: true, force: true });
});

describe("mcp-server — real subprocess + real client", () => {
  it("returns rows for a known customer", async () => {
    const client = new HttpMcpClient(ENDPOINT);
    try {
      const r = (await client.callTool("query_orders", {
        customerId: "00000000-0000-4000-8000-000000000001",
        limit: 3,
      })) as { content: Array<{ type: string; text: string }> };

      expect(Array.isArray(r.content)).toBe(true);
      expect(r.content[0]?.type).toBe("text");
      const payload = JSON.parse(r.content[0]!.text) as {
        rows: Array<{ id: string; status: string; total: number }>;
      };
      expect(payload.rows.length).toBeGreaterThan(0);
      expect(payload.rows.length).toBeLessThanOrEqual(3);
      expect(payload.rows[0]!.id.startsWith("ord-")).toBe(true);
    } finally {
      await client.close();
    }
  });

  it("rejects calls with a non-uuid customerId", async () => {
    const client = new HttpMcpClient(ENDPOINT);
    try {
      // MCP returns an error result (not a thrown exception) for tool-input
      // validation failures. Tolerate either shape.
      let raised = false;
      try {
        const r = (await client.callTool("query_orders", {
          customerId: "not-a-uuid",
          limit: 5,
        })) as { isError?: boolean; content?: unknown };
        if (r.isError) raised = true;
      } catch {
        raised = true;
      }
      expect(raised).toBe(true);
    } finally {
      await client.close();
    }
  });
});
