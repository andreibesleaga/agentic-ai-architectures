/**
 * Live smoke test — one archetype (hierarchical) over one ticket (T1) against
 * OpenRouter. Gated by RUN_LIVE_TESTS=1 so `bun test tests/` stays offline and
 * keyless; when unset it skips cleanly. Asserts shape only, never content.
 */
import { test, expect } from "bun:test";
import { OpenRouterLlm, MODEL_SMALL } from "../../src/llm.ts";
import { MetricsCollector } from "../../src/metrics.ts";
import { systemClock } from "../../src/trace.ts";
import { TICKETS } from "../../src/tickets.ts";
import { runHierarchical } from "../../src/archetypes/hierarchical.ts";

const live = process.env.RUN_LIVE_TESTS === "1";
const apiKey = process.env.OPENROUTER_API_KEY;

test.if(live)(
  "hierarchical resolves T1 against a real model (shape only)",
  async () => {
    if (!apiKey) throw new Error("RUN_LIVE_TESTS=1 but OPENROUTER_API_KEY is not set");
    // Use the cheap tier for the live smoke.
    const llm = new OpenRouterLlm(apiKey, MODEL_SMALL);
    const metrics = new MetricsCollector("hierarchical", systemClock);
    const res = await runHierarchical(llm, [TICKETS[0]!], metrics);

    expect(res.resolutions).toHaveLength(1);
    expect(res.resolutions[0]!.draftReply.length).toBeGreaterThan(0);
    expect(metrics.snapshot().totalTokens).toBeGreaterThan(0);
    expect(metrics.snapshot().llmCalls).toBeGreaterThan(0);
  },
  60_000,
);

test.if(!live)("live smoke skipped without RUN_LIVE_TESTS=1", () => {
  expect(live).toBe(false);
});
