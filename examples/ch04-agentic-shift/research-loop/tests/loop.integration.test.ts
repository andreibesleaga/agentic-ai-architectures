/**
 * Integration tests for src/loop.ts — require a real ANTHROPIC_API_KEY.
 *
 * Run with:
 *   npm run test:integration
 *
 * These tests hit the real Anthropic API and will consume tokens.
 * They are excluded from the default `npm test` run.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, expect, beforeEach, afterEach, beforeAll } from "vitest";

import { runLoop, resetClient } from "../src/loop.ts";
import { loadCheckpoint } from "../src/checkpoint.ts";

beforeAll(() => {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set — integration tests require a real API key."
    );
  }
  // Clear any override left by a prior unit test run so the next getClient()
  // call lazily constructs a real Anthropic client from ANTHROPIC_API_KEY.
  resetClient();
});

let tmpDir: string;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "rl-int-"));
  process.env.CHECKPOINT_DIR = tmpDir;
});

afterEach(() => {
  delete process.env.CHECKPOINT_DIR;
  rmSync(tmpDir, { recursive: true, force: true });
});

// ── golden path ───────────────────────────────────────────────────────────────

describe("integration: runLoop golden path", () => {
  it("returns a non-empty string for a simple factual question", async () => {
    const result = await runLoop("int-simple", "What is 2 + 2?");
    expect(typeof result).toBe("string");
    expect(result.trim().length).toBeGreaterThan(0);
  });

  it("returns a string that mentions the answer for basic arithmetic", async () => {
    const result = await runLoop("int-arith", "What is 10 multiplied by 5?");
    expect(result).toMatch(/50|fifty/i);
  });

  it("saves a checkpoint with at least 2 messages after completion", async () => {
    await runLoop("int-ck", "Name one planet in our solar system.");
    const ck = loadCheckpoint("int-ck");
    expect(ck.messages.length).toBeGreaterThanOrEqual(2);
  });
});

// ── tool-calling flow ─────────────────────────────────────────────────────────

describe("integration: runLoop tool-calling", () => {
  it("eventually returns an answer for a research question (may use web_search)", async () => {
    // The model may or may not call web_search for this — either path is valid
    const result = await runLoop(
      "int-research",
      "Give a one-sentence summary of the ReAct prompting strategy."
    );
    expect(typeof result).toBe("string");
    expect(result.trim().length).toBeGreaterThan(10);
  });
});

// ── checkpoint resume ─────────────────────────────────────────────────────────

describe("integration: checkpoint resume", () => {
  it("returns the cached answer on a second call without hitting the API again", async () => {
    const threadId = "int-resume";

    const firstAnswer = await runLoop(threadId, "What is the capital of France?");
    const ckAfterFirst = loadCheckpoint(threadId);
    const msgCountAfterFirst = ckAfterFirst.messages.length;

    // Second call: session is complete (ends with assistant turn).
    // runLoop must return the cached answer without calling the API,
    // so message count must stay exactly the same.
    const secondAnswer = await runLoop(threadId, "What is the capital of France?");
    const ckAfterSecond = loadCheckpoint(threadId);

    expect(secondAnswer).toBe(firstAnswer);
    expect(ckAfterSecond.messages.length).toBe(msgCountAfterFirst);
  });
});
