import { describe, it, expect } from "bun:test";
import { runAgent } from "../src/agent.ts";
import { ResultSchema } from "../src/result.ts";
import { makeFakeAgentClient, makeFakeVerifierClient } from "./fakes.ts";

describe("runAgent — happy path", () => {
  it("returns ok=true with the extracted FINAL: payload when the verifier passes", async () => {
    const { client } = makeFakeAgentClient([
      {
        content: "Thinking... FINAL: forty-two",
        prompt_tokens: 5,
        completion_tokens: 5,
      },
    ]);
    const result = await runAgent("What is the answer?", {
      client,
      verifierClient: makeFakeVerifierClient("PASS"),
    });

    const parsed = ResultSchema.parse(result);
    expect(parsed.ok).toBe(true);
    expect(parsed.output).toBe("forty-two");
    expect(parsed.iterations).toBe(1);
    expect(parsed.totalTokens).toBe(10);
    expect(parsed.reason).toBeUndefined();
  });
});

describe("runAgent — verifier reject", () => {
  it("returns ok=false with the verifier reason prefixed when the verifier rejects", async () => {
    const { client } = makeFakeAgentClient([
      { content: "FINAL: garbage", prompt_tokens: 1, completion_tokens: 1 },
    ]);
    const result = await runAgent("real question", {
      client,
      verifierClient: makeFakeVerifierClient("REJECT: wrong"),
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toBe("verifier-rejected: wrong");
    expect(result.iterations).toBe(1);
    expect(result.output).toBeUndefined();
  });
});

describe("runAgent — multi-iteration before FINAL", () => {
  it("keeps looping while the model has not emitted FINAL: yet", async () => {
    const { client, calls } = makeFakeAgentClient([
      { content: "still thinking 1", prompt_tokens: 1, completion_tokens: 1 },
      { content: "still thinking 2", prompt_tokens: 1, completion_tokens: 1 },
      { content: "FINAL: done", prompt_tokens: 1, completion_tokens: 1 },
    ]);
    const result = await runAgent("multi-step", {
      client,
      verifierClient: makeFakeVerifierClient("PASS"),
    });

    expect(result.ok).toBe(true);
    expect(result.output).toBe("done");
    expect(result.iterations).toBe(3);
    expect(calls.length).toBe(3);
  });
});
