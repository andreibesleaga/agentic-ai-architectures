/**
 * Seam tests (§1.1): MockLlm queue semantics, makeLlm selection without a key,
 * and the zod JSON boundary returning a typed error on bad input. Deterministic:
 * no network, no clock.
 */
import { describe, expect, test } from "bun:test";
import { MockLlm, makeLlm, parseJson } from "../src/llm.ts";
import { z } from "zod";

const req = (user = "hi") => ({ system: "sys", user });

describe("MockLlm", () => {
  test("consumes scripted replies in order", async () => {
    const llm = new MockLlm(["one", "two"]);
    expect((await llm.complete(req())).text).toBe("one");
    expect((await llm.complete(req())).text).toBe("two");
  });

  test("throws a clear error when the script is drained", async () => {
    const llm = new MockLlm(["only"]);
    await llm.complete(req());
    await expect(llm.complete(req())).rejects.toThrow(/script drained/i);
  });

  test("estimates usage deterministically as ceil(chars/4)", async () => {
    const llm = new MockLlm(["abcdefgh"]); // 8 chars -> 2 completion tokens
    const r = await llm.complete({ system: "ab", user: "cd" }); // 4 chars -> 1 prompt token
    expect(r.usage.completionTokens).toBe(2);
    expect(r.usage.promptTokens).toBe(1);
    expect(llm.live).toBe(false);
  });
});

describe("makeLlm", () => {
  test("returns a MockLlm when OPENROUTER_API_KEY is unset", () => {
    const saved = process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    try {
      const llm = makeLlm(["x"]);
      expect(llm.live).toBe(false);
      expect(llm).toBeInstanceOf(MockLlm);
    } finally {
      if (saved !== undefined) process.env.OPENROUTER_API_KEY = saved;
    }
  });
});

describe("parseJson boundary", () => {
  const Schema = z.object({ n: z.number() });

  test("returns a typed error string on invalid JSON", () => {
    const r = parseJson(Schema, "not json");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/invalid JSON/i);
  });

  test("returns a typed error string on schema mismatch", () => {
    const r = parseJson(Schema, '{"n":"oops"}');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/schema mismatch/i);
  });

  test("parses valid JSON, tolerating a markdown fence", () => {
    const r = parseJson(Schema, "```json\n{\"n\":42}\n```");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.n).toBe(42);
  });
});
