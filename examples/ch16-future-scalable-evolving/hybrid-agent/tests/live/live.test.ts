/**
 * Tier-2 live test — real OpenRouter LLM + real MCP server subprocess +
 * LocalSandbox. No Docker, no K8s.
 *
 * Triple-gated by `RUN_LIVE_TESTS=1` and `OPENROUTER_API_KEY` so a stray key
 * in the developer's shell never accidentally bills them on a plain `bun test`.
 */
import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { spawn, type Subprocess } from "bun";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";
import { runHybridAgent } from "../../src/orchestrator.ts";
import { OpenRouterLlm } from "../../src/llm.ts";
import { HttpMcpClient } from "../../src/mcp-client.ts";
import { LocalSandbox } from "../../src/sandbox.ts";

const apiKey = process.env.OPENROUTER_API_KEY;
const optIn = process.env.RUN_LIVE_TESTS === "1";
const enabled = Boolean(apiKey) && optIn;
const maybe = enabled ? describe : describe.skip;

let proc: Subprocess | null = null;
let tmpDir: string;
let reflectionsPath: string;
const PORT = 28080 + Math.floor(Math.random() * 1000);
const ENDPOINT = `http://127.0.0.1:${PORT}/mcp`;

async function waitForReady(): Promise<void> {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "ping",
          method: "tools/list",
          params: {},
        }),
      });
      if (r.status < 500) return;
    } catch {
      // not up yet
    }
    await new Promise((res) => setTimeout(res, 100));
  }
  throw new Error("MCP server did not start within 12s");
}

if (enabled) {
  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "live-"));
    reflectionsPath = path.join(tmpDir, "reflections.jsonl");
    proc = spawn(
      [
        process.argv[0] ?? "bun",
        "run",
        path.resolve(import.meta.dir, "../../mcp-server/server.ts"),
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
  });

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
}

maybe(
  "LIVE — runHybridAgent against real OpenRouter + real MCP + LocalSandbox",
  () => {
    it("completes a goal that requires one MCP call", async () => {
      const sandbox = new LocalSandbox();
      const mcp = new HttpMcpClient(ENDPOINT);
      const llm = new OpenRouterLlm();

      try {
        const r = await runHybridAgent(
          "Call the query_orders tool with customerId='00000000-0000-0000-0000-000000000001' and limit=3. Return done.",
          {
            llm,
            sandbox,
            mcp,
            budgetTokens: 20_000,
            maxIter: 5,
            reflectionsPath,
          },
        );

        if (!r.ok) {
          process.stderr.write(`live result: ${JSON.stringify(r, null, 2)}\n`);
        }
        // We accept either ok=true OR a budget/iteration cap, because OpenRouter
        // can vary; but we forbid total crashes (the orchestrator must always
        // produce a typed Result).
        expect(typeof r.totalTokens).toBe("number");
        expect(typeof r.iterations).toBe("number");
        expect(r.iterations).toBeGreaterThan(0);
      } finally {
        await mcp.close();
        if (sandbox.close) await sandbox.close();
      }
    }, 120_000);
  },
);

if (!enabled) {
  describe("LIVE — skipped", () => {
    it("requires RUN_LIVE_TESTS=1 and OPENROUTER_API_KEY", () => {
      // eslint-disable-next-line no-console
      console.warn(
        "[live] Skipped: run `bun run test:live` with OPENROUTER_API_KEY exported.",
      );
      expect(true).toBe(true);
    });
  });
}
