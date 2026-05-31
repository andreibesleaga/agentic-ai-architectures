import { describe, it, expect } from "bun:test";
import { runAgent } from "../src/agent.ts";
import {
  DEGRADE_AT,
  MAX_TOKENS,
  PRIMARY_MODEL,
  SMALL_MODEL,
} from "../src/config.ts";
import { makeFakeAgentClient, makeFakeVerifierClient } from "./fakes.ts";

describe("circuit breaker (§14.9.1 acceptance c)", () => {
  it("degrades from PRIMARY_MODEL to SMALL_MODEL once totalTokens crosses DEGRADE_AT", async () => {
    // Iteration 0: spend just over 75% of MAX_TOKENS in one shot.
    // Iteration 1: the guard at the top of the loop sees the threshold and
    // swaps `model` from PRIMARY to SMALL before the chat.completions.create
    // call, so the recorded `model` on call #1 is SMALL.
    const justOverThreshold = Math.ceil(MAX_TOKENS * DEGRADE_AT) + 1;
    const { client, calls } = makeFakeAgentClient([
      {
        content: "still thinking",
        prompt_tokens: 0,
        completion_tokens: justOverThreshold,
      },
      { content: "FINAL: 42", prompt_tokens: 1, completion_tokens: 1 },
    ]);

    const result = await runAgent("test goal", {
      client,
      verifierClient: makeFakeVerifierClient("PASS"),
    });

    expect(calls.length).toBeGreaterThanOrEqual(2);
    expect(calls[0]?.model).toBe(PRIMARY_MODEL);
    expect(calls[1]?.model).toBe(SMALL_MODEL);
    expect(result.ok).toBe(true);
    expect(result.output).toBe("42");
  });

  it("does not degrade if totalTokens stays below DEGRADE_AT", async () => {
    const wellBelow = 100;
    const { client, calls } = makeFakeAgentClient([
      { content: "FINAL: ok", prompt_tokens: 0, completion_tokens: wellBelow },
    ]);

    const result = await runAgent("test goal", {
      client,
      verifierClient: makeFakeVerifierClient("PASS"),
    });

    expect(result.ok).toBe(true);
    expect(calls[0]?.model).toBe(PRIMARY_MODEL);
  });
});
