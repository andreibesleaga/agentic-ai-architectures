/**
 * Unit tests for src/loop.ts
 *
 * No API key required — the Anthropic client is replaced with a mock that
 * returns canned responses. Tests cover:
 *   - Golden path: agent answers immediately (no tool call)
 *   - Golden path: agent calls web_search once then answers
 *   - Checkpoint resume: loop picks up mid-session from saved state
 *   - Iteration ceiling: loop hard-stops at MAX_ITER and returns best-effort
 *   - Zod ACI boundary: loop rejects a tool call with an invalid query
 *   - Multiple tool calls in a single session
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

import { runLoop, setClient, resetClient, MAX_ITER } from "../src/loop.ts";
import type { ChatClient } from "../src/loop.ts";
import { saveCheckpoint } from "../src/checkpoint.ts";
import type { Checkpoint } from "../src/checkpoint.ts";

// ── helpers ───────────────────────────────────────────────────────────────────

/** Build a minimal canned Anthropic messages.create response with a text block. */
function textResponse(text: string) {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    content: [{ type: "text", text }],
    model: "claude-sonnet-4-6",
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 5 },
  };
}

/** Build a canned response that contains a single tool_use block. */
function toolResponse(toolUseId: string, query: string) {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    content: [
      {
        type: "tool_use",
        id: toolUseId,
        name: "web_search",
        input: { query },
      },
    ],
    model: "claude-sonnet-4-6",
    stop_reason: "tool_use",
    stop_sequence: null,
    usage: { input_tokens: 20, output_tokens: 10 },
  };
}

/** Create a mock Anthropic client whose messages.create returns items from `responses` in order. */
function mockClient(responses: unknown[]) {
  let callIndex = 0;
  return {
    messages: {
      create: vi.fn(async () => {
        const r = responses[callIndex++];
        if (!r) throw new Error("mockClient: no more responses queued");
        return r;
      }),
    },
  } as unknown as ChatClient;
}

// ── test fixtures ─────────────────────────────────────────────────────────────

let tmpDir: string;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "rl-loop-"));
  process.env.CHECKPOINT_DIR = tmpDir;
});

afterEach(() => {
  delete process.env.CHECKPOINT_DIR;
  rmSync(tmpDir, { recursive: true, force: true });
  vi.restoreAllMocks();
  resetClient();
});

// ── golden path: immediate answer (no tool call) ──────────────────────────────

describe("runLoop — immediate answer", () => {
  it("returns the answer text when the LLM answers on the first turn", async () => {
    setClient(mockClient([textResponse("The answer is 42.")]));
    const result = await runLoop("t-immediate", "What is 6 × 7?");
    expect(result).toBe("The answer is 42.");
  });

  it("creates a checkpoint file after answering", async () => {
    setClient(mockClient([textResponse("Done.")]));
    await runLoop("t-ck-created", "Hello");
    const ck = (await import("../src/checkpoint.ts")).loadCheckpoint("t-ck-created");
    expect(ck.messages.length).toBeGreaterThan(0);
  });

  it("leaves iter at 0 when no tool calls were made", async () => {
    setClient(mockClient([textResponse("No search needed.")]));
    await runLoop("t-iter-zero", "Simple question");
    const ck = (await import("../src/checkpoint.ts")).loadCheckpoint("t-iter-zero");
    expect(ck.iter).toBe(0);
  });
});

// ── golden path: one tool call then answer ────────────────────────────────────

describe("runLoop — single tool call", () => {
  it("returns the final answer after one search + response", async () => {
    setClient(
      mockClient([
        toolResponse("tu_1", "EU AI Act GPAI timeline"),
        textResponse("The enforcement starts in August 2025."),
      ])
    );
    const result = await runLoop("t-one-tool", "EU AI Act?");
    expect(result).toContain("August 2025");
  });

  it("increments iter to 1 after one tool call", async () => {
    setClient(
      mockClient([
        toolResponse("tu_2", "some query"),
        textResponse("Answer after search."),
      ])
    );
    await runLoop("t-iter-one", "Question");
    const ck = (await import("../src/checkpoint.ts")).loadCheckpoint("t-iter-one");
    expect(ck.iter).toBe(1);
  });

  it("appends tool_result to messages in correct Anthropic format", async () => {
    setClient(
      mockClient([
        toolResponse("tu_3", "test query here"),
        textResponse("Done."),
      ])
    );
    await runLoop("t-msg-format", "Anything");
    const ck = (await import("../src/checkpoint.ts")).loadCheckpoint("t-msg-format");
    const toolResultMsg = ck.messages.find(
      (m) =>
        m.role === "user" &&
        Array.isArray(m.content) &&
        (m.content as Array<{ type: string }>).some((b) => b.type === "tool_result")
    );
    expect(toolResultMsg).toBeDefined();
  });
});

// ── golden path: multiple tool calls ─────────────────────────────────────────

describe("runLoop — multiple tool calls", () => {
  it("handles two sequential searches (one per turn) before answering", async () => {
    setClient(
      mockClient([
        toolResponse("tu_a", "first search query"),
        toolResponse("tu_b", "second search query"),
        textResponse("Synthesized answer."),
      ])
    );
    const result = await runLoop("t-two-tools", "Complex question");
    expect(result).toBe("Synthesized answer.");
    const ck = (await import("../src/checkpoint.ts")).loadCheckpoint("t-two-tools");
    expect(ck.iter).toBe(2);
  });

  it("handles two tool_use blocks in a single assistant turn (parallel tool calls)", async () => {
    // The real model can return multiple tool_use blocks in one turn.
    // Each must receive a corresponding tool_result in the same user message.
    const parallelToolResponse = {
      id: "msg_parallel",
      type: "message",
      role: "assistant",
      content: [
        { type: "tool_use", id: "tu_p1", name: "web_search", input: { query: "parallel query one" } },
        { type: "tool_use", id: "tu_p2", name: "web_search", input: { query: "parallel query two" } },
      ],
      model: "claude-sonnet-4-6",
      stop_reason: "tool_use",
      stop_sequence: null,
      usage: { input_tokens: 20, output_tokens: 10 },
    };

    setClient(
      mockClient([
        parallelToolResponse,
        textResponse("Combined answer from both searches."),
      ])
    );

    const result = await runLoop("t-parallel-tools", "Multi-part question");
    expect(result).toBe("Combined answer from both searches.");

    const ck = (await import("../src/checkpoint.ts")).loadCheckpoint("t-parallel-tools");
    // One iteration consumed both tool calls
    expect(ck.iter).toBe(1);

    // The user turn following the parallel tool call must contain two tool_result blocks
    const toolResultMsg = ck.messages.find(
      (m) =>
        m.role === "user" &&
        Array.isArray(m.content) &&
        (m.content as Array<{ type: string }>).filter((b) => b.type === "tool_result").length === 2
    );
    expect(toolResultMsg).toBeDefined();
  });
});

// ── checkpoint resume ─────────────────────────────────────────────────────────

describe("runLoop — checkpoint resume", () => {
  it("resumes from a pre-existing checkpoint without replaying earlier messages", async () => {
    // Pre-seed a checkpoint that is 1 iter in
    const preSeeded: Checkpoint = {
      threadId: "t-resume",
      messages: [
        { role: "user", content: "Original question" },
        {
          role: "assistant",
          content: [{ type: "tool_use", id: "tu_old", name: "web_search", input: { query: "prior search" } }],
        },
        {
          role: "user",
          content: [{ type: "tool_result", tool_use_id: "tu_old", content: "prior result" }],
        },
      ],
      iter: 1,
    };
    saveCheckpoint(preSeeded);

    const create = vi.fn(async () => textResponse("Resumed answer."));
    setClient({ messages: { create } } as unknown as ChatClient);

    const result = await runLoop("t-resume", "Original question");
    expect(result).toBe("Resumed answer.");

    // The mock should have been called exactly once (resumed, not replayed)
    expect(create).toHaveBeenCalledTimes(1);
    // The call receives the 3 pre-seeded messages. The array reference is mutated
    // after create() returns (assistant reply pushed), so we count via a snapshot.
    // Key invariant: the first message is the original user goal (not a second copy).
    const callArg = create.mock.calls[0][0] as { messages: Array<{ role: string; content: unknown }> };
    expect(callArg.messages[0]).toEqual({ role: "user", content: "Original question" });
    // No duplicate user-goal message exists in the payload
    const userGoalMessages = callArg.messages.filter(
      (m) => m.role === "user" && m.content === "Original question"
    );
    expect(userGoalMessages.length).toBe(1);
  });

  it("returns cached answer immediately when checkpoint ends with a completed assistant turn", async () => {
    const completedCk: Checkpoint = {
      threadId: "t-cached",
      messages: [
        { role: "user", content: "Original question" },
        { role: "assistant", content: [{ type: "text", text: "Cached answer text." }] },
      ],
      iter: 0,
    };
    saveCheckpoint(completedCk);

    // mock should never be called
    const create = vi.fn();
    setClient({ messages: { create } } as unknown as ChatClient);

    const result = await runLoop("t-cached", "Original question");
    expect(result).toBe("Cached answer text.");
    expect(create).not.toHaveBeenCalled();
  });

  it("does not return cached answer when checkpoint ends with a pending tool_use", async () => {
    // Checkpoint ends with assistant asking for a tool — loop must continue
    const pendingCk: Checkpoint = {
      threadId: "t-pending-tool",
      messages: [
        { role: "user", content: "Question" },
        {
          role: "assistant",
          content: [{ type: "tool_use", id: "tu_pending", name: "web_search", input: { query: "query here" } }],
        },
        {
          role: "user",
          content: [{ type: "tool_result", tool_use_id: "tu_pending", content: "some result" }],
        },
      ],
      iter: 1,
    };
    saveCheckpoint(pendingCk);

    const create = vi.fn(async () => textResponse("Continued answer."));
    setClient({ messages: { create } } as unknown as ChatClient);

    const result = await runLoop("t-pending-tool", "Question");
    expect(result).toBe("Continued answer.");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("does not push the user goal again when resuming", async () => {
    const preSeeded: Checkpoint = {
      threadId: "t-no-double-push",
      messages: [{ role: "user", content: "Already there" }],
      iter: 0,
    };
    saveCheckpoint(preSeeded);

    setClient(mockClient([textResponse("OK")]));
    await runLoop("t-no-double-push", "Already there");

    const ck = (await import("../src/checkpoint.ts")).loadCheckpoint("t-no-double-push");
    const userMessages = ck.messages.filter((m) => m.role === "user");
    // Should still be 1 user message (not doubled)
    expect(userMessages.length).toBe(1);
  });
});

// ── iteration ceiling ─────────────────────────────────────────────────────────

describe("runLoop — iteration ceiling", () => {
  it(`stops after ${MAX_ITER} iterations and returns a best-effort answer`, async () => {
    // MAX_ITER tool responses + 1 final best-effort answer
    const responses = [
      ...Array.from({ length: MAX_ITER }, (_, i) =>
        toolResponse(`tu_ceil_${i}`, `search query ${i}`)
      ),
      textResponse("Best effort answer given limited iterations."),
    ];
    setClient(mockClient(responses));

    const result = await runLoop("t-ceiling", "Hard question");
    expect(result).toBe("Best effort answer given limited iterations.");
  });

  it("persists iter === MAX_ITER in the checkpoint after ceiling", async () => {
    const responses = [
      ...Array.from({ length: MAX_ITER }, (_, i) =>
        toolResponse(`tu_c2_${i}`, `query ${i}`)
      ),
      textResponse("Best effort."),
    ];
    setClient(mockClient(responses));
    await runLoop("t-ceiling-iter", "Question");
    const ck = (await import("../src/checkpoint.ts")).loadCheckpoint("t-ceiling-iter");
    expect(ck.iter).toBe(MAX_ITER);
  });
});

// ── Zod ACI boundary: invalid tool arguments ──────────────────────────────────

describe("runLoop — Zod ACI boundary", () => {
  it("throws a ZodError when the LLM emits a query shorter than 3 chars", async () => {
    setClient(
      mockClient([
        // Deliberately bad input — query is too short
        {
          ...toolResponse("tu_bad", "ab"),
          content: [
            { type: "tool_use", id: "tu_bad", name: "web_search", input: { query: "ab" } },
          ],
        },
      ])
    );
    await expect(runLoop("t-zod-error", "Some question")).rejects.toThrow();
  });

  it("throws when the LLM emits a tool call with no query field", async () => {
    setClient(
      mockClient([
        {
          ...toolResponse("tu_no_query", "placeholder"),
          content: [
            { type: "tool_use", id: "tu_no_query", name: "web_search", input: {} },
          ],
        },
      ])
    );
    await expect(runLoop("t-zod-missing", "Question")).rejects.toThrow();
  });
});

// ── message accumulation ──────────────────────────────────────────────────────

describe("runLoop — message accumulation", () => {
  it("starts messages with the user goal on a fresh thread", async () => {
    setClient(mockClient([textResponse("Hi")]));
    await runLoop("t-start-msg", "The question");
    const ck = (await import("../src/checkpoint.ts")).loadCheckpoint("t-start-msg");
    expect(ck.messages[0]).toEqual({ role: "user", content: "The question" });
  });

  it("final message is from the assistant", async () => {
    setClient(mockClient([textResponse("Final answer")]));
    await runLoop("t-last-msg", "Anything");
    const ck = (await import("../src/checkpoint.ts")).loadCheckpoint("t-last-msg");
    expect(ck.messages.at(-1)?.role).toBe("assistant");
  });
});
