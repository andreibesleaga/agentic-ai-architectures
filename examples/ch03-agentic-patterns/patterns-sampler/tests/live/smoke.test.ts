/**
 * Live smoke test — gated by RUN_LIVE_TESTS=1 (and needs OPENROUTER_API_KEY).
 * Runs each pattern once against real models and asserts only SHAPE (non-empty
 * text somewhere in the trace, positive token usage), never content. When the
 * gate is unset the whole suite is skipped cleanly, so `bun test tests/` stays
 * offline and deterministic.
 */
import { describe, expect, test } from "bun:test";
import { OpenRouterLlm, type Llm } from "../../src/llm.ts";
import type { PatternResult, RunOpts } from "../../src/patterns/common.ts";

import * as p01 from "../../src/patterns/01-five-step-loop.ts";
import * as p02 from "../../src/patterns/02-reflection.ts";
import * as p03 from "../../src/patterns/03-tool-use.ts";
import * as p04 from "../../src/patterns/04-planning-dag.ts";
import * as p05 from "../../src/patterns/05-supervisor-team.ts";
import * as p06 from "../../src/patterns/06-evaluator-optimizer.ts";
import * as p07 from "../../src/patterns/07-dynamic-routing.ts";
import * as p08 from "../../src/patterns/08-handoff-swarm.ts";

const LIVE = process.env.RUN_LIVE_TESTS === "1" && !!process.env.OPENROUTER_API_KEY;
const suite = LIVE ? describe : describe.skip;

const DEMOS: Array<{ id: string; run(llm: Llm, opts?: RunOpts): Promise<PatternResult> }> = [
  { id: "01", run: p01.run },
  { id: "02", run: p02.run },
  { id: "03", run: p03.run },
  { id: "04", run: p04.run },
  { id: "05", run: p05.run },
  { id: "06", run: p06.run },
  { id: "07", run: p07.run },
  { id: "08", run: p08.run },
];

suite("live smoke (RUN_LIVE_TESTS=1)", () => {
  for (const demo of DEMOS) {
    test(
      `pattern ${demo.id} completes against a real model`,
      async () => {
        const result = await demo.run(new OpenRouterLlm(), { silent: true });
        expect(result.calls).toBeGreaterThan(0);
        expect(result.lines.length).toBeGreaterThan(0);
        expect(result.summary.length).toBeGreaterThan(0);
      },
      60_000,
    );
  }
});
