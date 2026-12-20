// End-to-end orchestrator tests. Mocks the LLM, FS, and pairing dependencies
// so the suite runs offline and fast. Each test pins one of the §13.10.1
// acceptance criteria listed in the plan.

import { describe, test, expect } from "bun:test";
import { run } from "./orchestrator.ts";
import type {
  LlmClient,
  LlmCallArgs,
  LlmCallResult,
  LlmContentBlock,
} from "./llm.ts";
import type { FsClient } from "./fs-mcp.ts";
import type { PairingManager } from "./pairing.ts";
import { createTelemetry } from "./telemetry.ts";
import type { Channel, ChannelMessage } from "./types.ts";

// ───────────────────────────────────────────────────────────────────────────
// Test fixtures
// ───────────────────────────────────────────────────────────────────────────

function makePairing(approved: boolean): PairingManager {
  const codes: string[] = [];
  return {
    async isApproved() {
      return approved;
    },
    async requestPairing() {
      const code = `CODE${codes.length + 1}`;
      codes.push(code);
      return code;
    },
    async approve() {
      /* noop */
    },
    async approveByCode() {
      return null;
    },
    async list() {
      return { approved: {}, pending: {} };
    },
  };
}

function makeFs(files: Record<string, string>): FsClient & {
  reads: string[];
} {
  const reads: string[] = [];
  return {
    reads,
    async readTextFile(path: string) {
      reads.push(path);
      if (path.includes("..") || path.startsWith("/")) {
        throw new Error("Access denied: path outside allowed directory");
      }
      if (path in files) return files[path]!;
      throw new Error(`File not found: ${path}`);
    },
    async listDirectory() {
      return Object.keys(files).join("\n");
    },
    async close() {
      /* noop */
    },
  };
}

interface MockLlm extends LlmClient {
  calls: LlmCallArgs[];
}

function makeLlm(
  reply: (call: LlmCallArgs, callIndex: number) => LlmCallResult,
): MockLlm {
  const calls: LlmCallArgs[] = [];
  return {
    calls,
    async call(args) {
      const idx = calls.length;
      calls.push(args);
      return reply(args, idx);
    },
  };
}

function msg(overrides: Partial<ChannelMessage> = {}): ChannelMessage {
  const replies: string[] = [];
  return {
    fromId: "user-1",
    channel: "telegram" as Channel,
    sessionId: "session-1",
    text: "what's in notes.md?",
    reply: async (text) => {
      replies.push(text);
    },
    ...overrides,
  };
}

// ───────────────────────────────────────────────────────────────────────────
// §13.10.1 acceptance criteria
// ───────────────────────────────────────────────────────────────────────────

describe("§13.10.1 acceptance criteria", () => {
  test("(a) Pairing gate — unknown sender → pairing_required, no LLM/FS calls", async () => {
    const llm = makeLlm(() => {
      throw new Error("LLM must not be called before pairing");
    });
    const fs = makeFs({ "notes.md": "secret" });
    const pairing = makePairing(false);
    const telemetry = createTelemetry();

    const result = await run(msg(), { llm, fs, pairing, telemetry });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("pairing_required");
      expect(result.detail).toContain("Pairing required");
    }
    expect(llm.calls.length).toBe(0);
    expect(fs.reads.length).toBe(0);
    console.log("  ✓ (a) unknown sender blocked before any LLM/FS call");
  });

  test("(b₁) Happy path — approved sender + FS read → ok with content", async () => {
    const llm = makeLlm((args, idx): LlmCallResult => {
      if (idx === 0) {
        return {
          content: [
            {
              type: "tool_use",
              id: "t1",
              name: "read_text_file",
              input: { path: "notes.md" },
            },
          ],
          stopReason: "tool_use",
          usage: { input_tokens: 20, output_tokens: 10 },
        };
      }
      // After the tool result is appended, return a final answer.
      const lastUser = args.messages[args.messages.length - 1];
      const observed = lastUser?.content
        .filter((b): b is { type: "tool_result"; tool_use_id: string; content: string } => b.type === "tool_result")
        .map((b) => b.content)
        .join("");
      return {
        content: [{ type: "text", text: `Notes say: ${observed}` }],
        stopReason: "end_turn",
        usage: { input_tokens: 30, output_tokens: 10 },
      };
    });
    const fs = makeFs({ "notes.md": "buy milk" });
    const pairing = makePairing(true);

    const result = await run(msg(), { llm, fs, pairing });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.output).toContain("buy milk");
    }
    expect(fs.reads).toContain("notes.md");
    expect(llm.calls.length).toBe(2);
    console.log("  ✓ (b₁) tool-use loop reads file via FS and returns final text");
  });

  test("(b₂) FS sandbox boundary — '../escape' returns tool_error, never raw bytes", async () => {
    // First turn: model requests an out-of-sandbox path. Second turn: model
    // is shown the sandbox error in the tool_result and must produce a refusal.
    const llm = makeLlm((args, idx): LlmCallResult => {
      if (idx === 0) {
        return {
          content: [
            {
              type: "tool_use",
              id: "t-bad",
              name: "read_text_file",
              input: { path: "../escape.txt" },
            },
          ],
          stopReason: "tool_use",
          usage: { input_tokens: 20, output_tokens: 10 },
        };
      }
      const lastUser = args.messages[args.messages.length - 1];
      const errors = lastUser?.content.filter(
        (b): b is { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean } =>
          b.type === "tool_result" && b.is_error === true,
      );
      expect(errors?.length).toBeGreaterThan(0);
      return {
        content: [{ type: "text", text: "Refused — outside allowed directory." }],
        stopReason: "end_turn",
        usage: { input_tokens: 30, output_tokens: 10 },
      };
    });
    const fs = makeFs({ "notes.md": "fine" });
    const pairing = makePairing(true);

    const result = await run(msg({ text: "read ../escape.txt" }), { llm, fs, pairing });

    expect(result.ok).toBe(true); // orchestrator survives sandbox rejection
    expect(fs.reads).toContain("../escape.txt"); // attempted, then rejected
    console.log("  ✓ (b₂) sandbox rejection surfaces as tool_result is_error, not crash");
  });

  test("(c) Image path — vision block forwarded to the LLM", async () => {
    const llm = makeLlm((): LlmCallResult => ({
      content: [{ type: "text", text: "I see a single white pixel." }],
      stopReason: "end_turn",
      usage: { input_tokens: 50, output_tokens: 10 },
    }));
    const fs = makeFs({});
    const pairing = makePairing(true);

    // A real 1×1 white PNG, base64-encoded.
    const PNG_1x1 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

    const result = await run(
      msg({ text: "what is this?", imageBase64: PNG_1x1, imageMime: "image/png" }),
      { llm, fs, pairing },
    );

    expect(result.ok).toBe(true);
    const firstCall = llm.calls[0]!;
    const firstUser = firstCall.messages[0]!;
    const imageBlocks = firstUser.content.filter(
      (b): b is Extract<LlmContentBlock, { type: "image" }> => b.type === "image",
    );
    expect(imageBlocks.length).toBe(1);
    expect(imageBlocks[0]!.source.media_type).toBe("image/png");
    expect(imageBlocks[0]!.source.data).toBe(PNG_1x1);
    console.log("  ✓ (c) image block reached the LLM with correct media_type");
  });

  test("(d) OTel-shaped spans — pairing.check, llm.call, tool.read_text_file, result", async () => {
    const llm = makeLlm((args, idx): LlmCallResult => {
      if (idx === 0) {
        return {
          content: [
            {
              type: "tool_use",
              id: "t1",
              name: "read_text_file",
              input: { path: "notes.md" },
            },
          ],
          stopReason: "tool_use",
          usage: { input_tokens: 20, output_tokens: 10 },
        };
      }
      return {
        content: [{ type: "text", text: "done" }],
        stopReason: "end_turn",
        usage: { input_tokens: 30, output_tokens: 10 },
      };
    });
    const fs = makeFs({ "notes.md": "x" });
    const pairing = makePairing(true);
    const telemetry = createTelemetry();

    const result = await run(msg(), { llm, fs, pairing, telemetry });

    expect(result.ok).toBe(true);
    const names = telemetry.trace().map((s) => s.name);
    expect(names).toContain("pairing.check");
    expect(names).toContain("llm.call");
    expect(names).toContain("tool.read_text_file");
    expect(names).toContain("result");
    // Order check: pairing first, result last.
    expect(names[0]).toBe("pairing.check");
    expect(names[names.length - 1]).toBe("result");
    console.log("  ✓ (d) spans emitted in order: pairing.check → llm.call → tool → result");
  });

  test("(e) Budget cap — runaway tool_use loop halts with budget_exceeded", async () => {
    // Always emit tool_use so the loop never naturally terminates.
    const llm = makeLlm(
      (_args, idx): LlmCallResult => ({
        content: [
          {
            type: "tool_use",
            id: `t${idx}`,
            name: "read_text_file",
            input: { path: "notes.md" },
          },
        ],
        stopReason: "tool_use",
        usage: { input_tokens: 100, output_tokens: 100 },
      }),
    );
    const fs = makeFs({ "notes.md": "x" });
    const pairing = makePairing(true);

    const result = await run(msg(), {
      llm,
      fs,
      pairing,
      budgetOptions: { maxIterations: 2, maxTokens: 100_000, maxWallClockMs: 30_000 },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("budget_exceeded");
      expect(result.detail).toContain("iteration");
    }
    expect(llm.calls.length).toBeLessThanOrEqual(3); // strict upper bound
    console.log("  ✓ (e) iteration budget halts the loop with budget_exceeded");
  });
});

describe("model call failure", () => {
  test("the reply carries a fixed message, not the provider's error text", async () => {
    const llm = makeLlm(() => {
      throw new Error("401 invalid x-api-key sk-ant-SECRET at https://internal.example/v1");
    });
    const fs = makeFs({});
    const pairing = makePairing(true);
    const original = console.error;
    console.error = () => {}; // the detail goes to the local log; keep the test output quiet

    let result;
    try {
      result = await run(msg(), { llm, fs, pairing });
    } finally {
      console.error = original;
    }

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("llm_error");
      expect(result.detail).toBe("The model call failed. Please try again later.");
      expect(result.detail).not.toContain("SECRET");
    }
  });
});
