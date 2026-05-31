import { describe, it, expect } from "bun:test";
import { runAgent } from "../src/agent.ts";
import {
  MAX_ITERATIONS,
  MAX_TOKENS,
  MAX_WALL_CLOCK_MS,
} from "../src/config.ts";
import { makeFakeAgentClient, makeFakeVerifierClient } from "./fakes.ts";

describe("hard guardrails (§14.9.1 acceptance b)", () => {
  it("returns reason='budget-exhausted' once total tokens hit MAX_TOKENS", async () => {
    // Two iterations each spending more than half the budget → second iter
    // pushes total ≥ MAX_TOKENS, the third iter's guard fires first thing.
    const big = Math.ceil(MAX_TOKENS / 2) + 1;
    const { client } = makeFakeAgentClient([
      { content: "thinking 1", prompt_tokens: 0, completion_tokens: big },
      { content: "thinking 2", prompt_tokens: 0, completion_tokens: big },
      { content: "noop", prompt_tokens: 0, completion_tokens: 0 },
    ]);

    const result = await runAgent("test goal", {
      client,
      verifierClient: makeFakeVerifierClient("PASS"),
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toBe("budget-exhausted");
    expect(result.totalTokens).toBeGreaterThanOrEqual(MAX_TOKENS);
  });

  it("returns reason='iteration-cap' if the model never emits FINAL: within MAX_ITERATIONS", async () => {
    const { client, calls } = makeFakeAgentClient([
      { content: "still thinking", prompt_tokens: 1, completion_tokens: 1 },
    ]);

    const result = await runAgent("test goal", {
      client,
      verifierClient: makeFakeVerifierClient("PASS"),
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toBe("iteration-cap");
    expect(result.iterations).toBe(MAX_ITERATIONS);
    expect(calls.length).toBe(MAX_ITERATIONS);
  });

  it("returns reason='wall-clock-exceeded' when synthetic now() runs past MAX_WALL_CLOCK_MS", async () => {
    const { client } = makeFakeAgentClient([
      { content: "noop", prompt_tokens: 0, completion_tokens: 0 },
    ]);

    // Fake clock: first call = t0, then every subsequent call adds 2x the cap.
    let t = 0;
    const now = () => {
      const v = t;
      t += MAX_WALL_CLOCK_MS * 2;
      return v;
    };

    const result = await runAgent("test goal", {
      client,
      verifierClient: makeFakeVerifierClient("PASS"),
      now,
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toBe("wall-clock-exceeded");
  });
});
