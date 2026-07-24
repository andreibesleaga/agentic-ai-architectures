/**
 * Metrics accounting math with a fake clock — zero wall-clock flakiness.
 */
import { test, expect, describe } from "bun:test";
import { MetricsCollector } from "../src/metrics.ts";
import { FakeClock } from "../src/trace.ts";
import { MockLlm, estimateTokens } from "../src/llm.ts";
import { makeAgent } from "../src/agent.ts";
import { z } from "zod";

describe("MetricsCollector", () => {
  test("wall ms comes from the injected clock, not the wall clock", () => {
    const m = new MetricsCollector("x", new FakeClock([1000, 1250]));
    m.start();
    m.finish();
    expect(m.snapshot().wallMs).toBe(250);
  });

  test("tallies calls, coord calls, resolve calls and tokens", () => {
    const m = new MetricsCollector("x", new FakeClock([0, 0]));
    m.start();
    m.record({ promptTokens: 10, completionTokens: 4 }, "coord");
    m.record({ promptTokens: 20, completionTokens: 8 }, "resolve");
    m.record({ promptTokens: 5, completionTokens: 1 }, "coord", 2); // a retry: 2 calls
    m.finish();
    const s = m.snapshot();
    expect(s.llmCalls).toBe(4);
    expect(s.coordCalls).toBe(3);
    expect(s.resolveCalls).toBe(1);
    expect(s.promptTokens).toBe(35);
    expect(s.completionTokens).toBe(13);
    expect(s.totalTokens).toBe(48);
  });

  test("resolveTicket is idempotent per ticket id", () => {
    const m = new MetricsCollector("x", new FakeClock([0, 0]));
    m.resolveTicket("T1");
    m.resolveTicket("T1");
    m.resolveTicket("T2");
    expect(m.snapshot().ticketsResolved).toBe(2);
  });
});

describe("LLM seam", () => {
  test("MockLlm consumes its script in order and estimates usage as ceil(chars/4)", async () => {
    const llm = new MockLlm(["hello", "world!!"]);
    const a = await llm.complete({ system: "ab", user: "cd" });
    expect(a.text).toBe("hello");
    expect(a.usage.completionTokens).toBe(estimateTokens("hello")); // ceil(5/4)=2
    expect(a.usage.promptTokens).toBe(estimateTokens("abcd")); // ceil(4/4)=1
    const b = await llm.complete({ system: "", user: "" });
    expect(b.text).toBe("world!!");
  });

  test("MockLlm throws a clear error when the script is drained", async () => {
    const llm = new MockLlm([]);
    await expect(llm.complete({ system: "", user: "" })).rejects.toThrow(/drained/);
    expect(llm.live).toBe(false);
  });

  test("agent.ask retries once on a schema-invalid reply, then succeeds (calls=2)", async () => {
    const schema = z.object({ n: z.number() });
    const llm = new MockLlm([`{"n":"not-a-number"}`, `{"n":42}`]);
    const agent = makeAgent("t", "system", llm);
    const r = await agent.ask("go", schema);
    expect(r.value.n).toBe(42);
    expect(r.calls).toBe(2);
  });

  test("agent.ask throws after two unparseable replies", async () => {
    const schema = z.object({ n: z.number() });
    const llm = new MockLlm(["not json", "still not json"]);
    const agent = makeAgent("t", "system", llm);
    await expect(agent.ask("go", schema)).rejects.toThrow(/twice/);
  });
});
