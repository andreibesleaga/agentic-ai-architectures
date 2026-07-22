#!/usr/bin/env bun
/**
 * Ch16 §16.7 — CLI entry point.
 *
 * Wires the real OpenAI/OpenRouter LLM client, the real MCP HTTP client, and
 * either `LocalSandbox` (default) or `KubernetesSandbox` (when `K8S_SANDBOX=1`).
 * Calls `runHybridAgent` and prints the typed result + reflection path.
 */
import { MCP_ENDPOINT, USE_K8S_SANDBOX, REFLECTIONS_PATH } from "./config.ts";
import { OpenRouterLlm } from "./llm.ts";
import { HttpMcpClient } from "./mcp-client.ts";
import {
  KubernetesSandbox,
  LocalSandbox,
  type AgentSandbox,
} from "./sandbox.ts";
import { runHybridAgent } from "./orchestrator.ts";

const DEFAULT_GOAL =
  "Use the query_orders MCP tool to list 3 orders for customer 00000000-0000-4000-8000-000000000001. Then return done.";

async function main(): Promise<number> {
  const goal = process.argv.slice(2).join(" ").trim() || DEFAULT_GOAL;

  const llm = new OpenRouterLlm();
  const mcp = new HttpMcpClient(MCP_ENDPOINT);
  const sandbox: AgentSandbox = USE_K8S_SANDBOX
    ? new KubernetesSandbox()
    : new LocalSandbox();

  try {
    const t0 = Date.now();
    const result = await runHybridAgent(goal, { llm, sandbox, mcp });
    const elapsedMs = Date.now() - t0;

    process.stdout.write(
      `\n--- result ---\n${JSON.stringify(result, null, 2)}\n`,
    );
    process.stdout.write(
      `elapsed: ${elapsedMs} ms\nreflections: ${REFLECTIONS_PATH}\n`,
    );
    return result.ok ? 0 : 1;
  } finally {
    await mcp.close().catch(() => undefined);
    if ("close" in sandbox && sandbox.close) {
      await sandbox.close().catch(() => undefined);
    }
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    process.stderr.write(
      `Unexpected error: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    process.exit(99);
  });
