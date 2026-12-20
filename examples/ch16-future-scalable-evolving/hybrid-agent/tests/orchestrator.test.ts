import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";
import { runHybridAgent } from "../src/orchestrator.ts";
import { FakeLlm, FakeMcpClient, FakeSandbox } from "./fakes.ts";
import { openRouterBaseUrl } from "../src/config.ts";
import { OpenRouterLlm } from "../src/llm.ts";

let tmp: string;
let reflectionsPath: string;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "orch-"));
  reflectionsPath = path.join(tmp, "reflections.jsonl");
});

afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe("runHybridAgent — happy paths", () => {
  it("dispatches a {kind:'tool'} step through MCP and returns ok", async () => {
    const llm = new FakeLlm([
      {
        tokensUsed: 100,
        candidate: {
          steps: [{ kind: "tool", tool: "query_orders", args: { limit: 5 } }],
        },
      },
    ]);
    const mcp = new FakeMcpClient({ rows: [{ id: "ord-1" }] });
    const sandbox = new FakeSandbox();

    const r = await runHybridAgent("get orders", {
      llm,
      sandbox,
      mcp,
      budgetTokens: 1000,
      maxIter: 5,
      reflectionsPath,
    });

    expect(r.ok).toBe(true);
    expect(r.iterations).toBe(1);
    expect(r.totalTokens).toBe(100);
    expect(mcp.calls.length).toBe(1);
    expect(mcp.calls[0]!.name).toBe("query_orders");
    expect(mcp.calls[0]!.args.limit).toBe(5);
    expect(sandbox.calls.length).toBe(0);
  });

  it("dispatches a {kind:'exec'} step through the sandbox and returns ok", async () => {
    const llm = new FakeLlm([
      {
        tokensUsed: 50,
        candidate: { steps: [{ kind: "exec", command: "echo hello" }] },
      },
    ]);
    const mcp = new FakeMcpClient();
    const sandbox = new FakeSandbox({
      stdout: "hello\n",
      stderr: "",
      exitCode: 0,
      tokensUsed: 0,
    });

    const r = await runHybridAgent("run echo", {
      llm,
      sandbox,
      mcp,
      reflectionsPath,
    });

    expect(r.ok).toBe(true);
    expect(sandbox.calls.length).toBe(1);
    expect(sandbox.calls[0]!.command).toBe("echo hello");
    expect(mcp.calls.length).toBe(0);
  });
});

describe("runHybridAgent — exhaustion paths write a §6.4 reflection", () => {
  it("budget-exhausted: spent ≥ budget after a malformed-plan iteration burns tokens", async () => {
    // Iter 0: LLM spends 2000 tokens but returns a malformed plan → schema
    // reject, loop continues. Iter 1: top-of-loop guard sees spent=2000 ≥
    // budget=1500 → returns budget-exhausted before another LLM call.
    const llm = new FakeLlm([
      { tokensUsed: 2000, candidate: { _parseError: "junk" } },
      {
        tokensUsed: 2000,
        candidate: { steps: [{ kind: "exec", command: "echo b" }] },
      },
    ]);
    const r = await runHybridAgent("burn budget", {
      llm,
      sandbox: new FakeSandbox(),
      mcp: new FakeMcpClient(),
      budgetTokens: 1500,
      maxIter: 5,
      reflectionsPath,
    });

    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("budget-exhausted");
    expect(r.iterations).toBe(2);

    const lines = (await fs.readFile(reflectionsPath, "utf-8"))
      .trim()
      .split("\n");
    expect(lines.length).toBe(1);
    expect(JSON.parse(lines[0]!).reason).toBe("budget-exhausted");
  });

  it("iteration-cap: LLM never returns a valid plan", async () => {
    const llm = new FakeLlm([
      { tokensUsed: 10, candidate: { _parseError: "junk" } },
    ]);
    const r = await runHybridAgent("never-valid", {
      llm,
      sandbox: new FakeSandbox(),
      mcp: new FakeMcpClient(),
      budgetTokens: 100000,
      maxIter: 3,
      reflectionsPath,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("iteration-cap");
    expect(r.iterations).toBe(3);

    const reflection = JSON.parse(
      (await fs.readFile(reflectionsPath, "utf-8")).trim(),
    );
    expect(reflection.reason).toBe("iteration-cap");
    expect(Array.isArray(reflection.trace)).toBe(true);
  });

  it("schema-reject: malformed plan is captured in trace and loop continues", async () => {
    const llm = new FakeLlm([
      { tokensUsed: 5, candidate: { steps: "not-an-array" } },
      {
        tokensUsed: 5,
        candidate: { steps: [{ kind: "exec", command: "echo ok" }] },
      },
    ]);
    const r = await runHybridAgent("recover", {
      llm,
      sandbox: new FakeSandbox(),
      mcp: new FakeMcpClient(),
      budgetTokens: 100000,
      maxIter: 5,
      reflectionsPath,
    });
    expect(r.ok).toBe(true);
    expect(r.trace[0]).toEqual({ rejected: "schema" });
    expect(r.iterations).toBe(2);
  });
});

describe("OPENROUTER_BASE_URL", () => {
  const savedUrl = process.env.OPENROUTER_BASE_URL;
  const savedKey = process.env.OPENROUTER_API_KEY;
  afterEach(() => {
    if (savedUrl === undefined) delete process.env.OPENROUTER_BASE_URL;
    else process.env.OPENROUTER_BASE_URL = savedUrl;
    if (savedKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = savedKey;
  });

  // No network: the client is only constructed, never called.
  it("defaults to OpenRouter when unset", () => {
    delete process.env.OPENROUTER_BASE_URL;
    process.env.OPENROUTER_API_KEY = "k";
    expect(openRouterBaseUrl()).toBe("https://openrouter.ai/api/v1");
    expect(new OpenRouterLlm()["client"].baseURL).toBe("https://openrouter.ai/api/v1");
  });

  it("is read from the environment when set", () => {
    process.env.OPENROUTER_BASE_URL = "http://localhost:11434/v1";
    process.env.OPENROUTER_API_KEY = "k";
    expect(openRouterBaseUrl()).toBe("http://localhost:11434/v1");
    expect(new OpenRouterLlm()["client"].baseURL).toBe("http://localhost:11434/v1");
  });

  it("accepts https to any host and http to this machine only", () => {
    process.env.OPENROUTER_BASE_URL = "https://gateway.example.org/v1";
    expect(openRouterBaseUrl()).toBe("https://gateway.example.org/v1");
    process.env.OPENROUTER_BASE_URL = "http://127.0.0.1:11434/v1";
    expect(openRouterBaseUrl()).toBe("http://127.0.0.1:11434/v1");
  });

  it("refuses plain http to another host, so the key is never sent in clear", () => {
    process.env.OPENROUTER_BASE_URL = "http://gateway.example.org/v1";
    expect(() => openRouterBaseUrl()).toThrow("must use https");
  });
});
