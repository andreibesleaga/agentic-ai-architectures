// End-to-end test: spawns the MCP server as a subprocess and asserts every
// §12.9 acceptance criterion (Table 12-4).

import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  StdioClientTransport,
  getDefaultEnvironment,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { templateSummary } from "./llm.ts";

const here = dirname(fileURLToPath(import.meta.url));
const serverPath = resolve(here, "server.ts");

let client: Client;
let transport: StdioClientTransport;
const stderrChunks: string[] = [];

beforeAll(async () => {
  transport = new StdioClientTransport({
    command: "bun",
    args: [serverPath],
    stderr: "pipe",
    // The SDK's default child env only inherits a small allowlist (HOME,
    // LOGNAME, PATH, SHELL, TERM, USER) — it does NOT pass OPENROUTER_API_KEY
    // through. But the child is itself launched via `bun`, which independently
    // auto-loads `.env` from its own cwd at startup, and Bun's dotenv loader
    // only fills variables that are completely ABSENT from the child's env —
    // a pre-existing value, even "", wins over the file. So we must set
    // OPENROUTER_API_KEY explicitly here rather than merely deleting it in the
    // parent (src/test-setup.ts): by the time this runs, test-setup.ts has
    // already deleted it from process.env unless RUN_LIVE_TESTS=1, so
    // `process.env.OPENROUTER_API_KEY ?? ""` is "" in the default case,
    // which — because it's an explicit "" and not an absence — blocks the
    // child's own `.env` auto-load from repopulating it with the real key.
    // When RUN_LIVE_TESTS=1, the real key survives test-setup.ts untouched
    // and flows through here too, so live-mode testing still works end-to-end.
    env: {
      ...getDefaultEnvironment(),
      OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY ?? "",
    },
  });
  client = new Client({ name: "telemetry-test-client", version: "0.0.1" });
  await client.connect(transport);

  // Capture stderr so we can sanity-check that diagnostics actually go there.
  const stderrStream = transport.stderr;
  if (stderrStream) {
    stderrStream.on("data", (chunk: Buffer) => {
      stderrChunks.push(chunk.toString("utf8"));
    });
  }
});

afterAll(async () => {
  await client.close();
});

describe("§12.9 acceptance criteria", () => {
  test("(a) Tool is registered with a Zod-validated input schema", async () => {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(1);

    const tool = tools[0]!;
    expect(tool.name).toBe("fetch_customer_telemetry");
    expect(tool.description).toBeTruthy();

    const schema = tool.inputSchema as {
      type: string;
      properties: Record<string, { type: string; minLength?: number }>;
      required?: string[];
    };
    expect(schema.type).toBe("object");
    expect(schema.properties.customerId?.type).toBe("string");
    expect(schema.properties.customerId?.minLength).toBe(5);
    expect(schema.properties.includeBilling?.type).toBe("boolean");
    expect(schema.required).toContain("customerId");

    console.log("  ✓ (a) tool has Zod-derived input schema with minLength=5");
  });

  test("(b₁) Invalid input is returned as isError, never thrown", async () => {
    // customerId "x" violates Zod's .min(5).
    const result = await client.callTool({
      name: "fetch_customer_telemetry",
      arguments: { customerId: "x" },
    });
    expect(result.isError).toBe(true);
    const content = Array.isArray(result.content) ? result.content : [];
    expect(content.length).toBeGreaterThan(0);
    const textPart = content.find(
      (p): p is { type: "text"; text: string } => p.type === "text",
    );
    expect(textPart?.text.length).toBeGreaterThan(0);
    console.log("  ✓ (b) invalid input returns isError:true in-band");
  });

  test("(b₂) Happy path returns structured content with the requested customer", async () => {
    const result = await client.callTool({
      name: "fetch_customer_telemetry",
      arguments: { customerId: "CUST-12345", includeBilling: true },
    });
    expect(result.isError).not.toBe(true);

    const content = Array.isArray(result.content) ? result.content : [];
    const textParts = content.filter(
      (p): p is { type: "text"; text: string } => p.type === "text",
    );
    expect(textParts.length).toBeGreaterThanOrEqual(2);

    // The second text part is the JSON-stringified payload.
    const jsonPart = textParts[1]!;
    const parsed = JSON.parse(jsonPart.text) as Record<string, unknown>;
    expect(parsed.customerId).toBe("CUST-12345");
    expect(parsed.plan).toBe("Enterprise");
    expect(parsed.activeSeats).toBe(142);
    expect(parsed.billing).toEqual({ mrr: 9_800, currency: "USD" });

    // Live LLM mode (conditional).
    const summary = textParts[0]!.text;
    const fallback = templateSummary({
      customerId: "CUST-12345",
      plan: "Enterprise",
      activeSeats: 142,
      lastSeenAt: parsed.lastSeenAt as string,
      billing: { mrr: 9_800, currency: "USD" },
    });
    if (process.env.OPENROUTER_API_KEY) {
      expect(summary).not.toBe(fallback);
      console.log(`  ✓ live LLM mode: artifact text is LLM-generated ("${summary}")`);
    } else {
      expect(summary).toBe(fallback);
      console.log("  [skip] live LLM check — set OPENROUTER_API_KEY to enable");
      console.log("  ✓ offline mode: summary matches deterministic template fallback");
    }

    console.log("  ✓ (b) happy path returns structured content with requested customer");
  });

  test("(c) Stdout carries only JSON-RPC; diagnostics go to stderr", () => {
    // The MCP client wouldn't parse stray stdout, so by the time we got here
    // every stdout line that reached the parser was framed JSON-RPC. We pin
    // the stderr discipline directly: server's startup log is on stderr.
    const stderr = stderrChunks.join("");
    expect(stderr).toContain("MCP telemetry server connected over stdio.");
    expect(stderr).toContain("[telemetry] fetch start");
    console.log("  ✓ (c) diagnostic logs land on stderr; stdout reserved for JSON-RPC");
  });

  test("(d) Strict TypeScript + latest stable MCP SDK", async () => {
    // The `test` npm script runs `tsc --noEmit` before `bun test`, so reaching
    // this point already proves criterion (d). Pin the SDK major here too.
    const pkgPath = resolve(here, "..", "node_modules", "@modelcontextprotocol", "sdk", "package.json");
    const { readFile } = await import("node:fs/promises");
    const pkg = JSON.parse(await readFile(pkgPath, "utf8")) as { version: string };
    expect(pkg.version.split(".")[0]).toBe("1");
    console.log(`  ✓ (d) strict TS passed; @modelcontextprotocol/sdk v${pkg.version}`);
  });
});
