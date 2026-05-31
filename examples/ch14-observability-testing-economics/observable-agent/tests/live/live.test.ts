/**
 * LIVE — exercises the real OpenRouter API. Opt-in:
 *   bun run test:live              # the npm script sets RUN_LIVE_TESTS=1 for you
 *
 * Two gates so a stray OPENROUTER_API_KEY in the shell never accidentally
 * bills the user via a plain `bun test` run:
 *   1. RUN_LIVE_TESTS=1 must be explicitly set
 *   2. OPENROUTER_API_KEY must be present
 */
import { describe, it, expect } from "bun:test";
import { runAgent } from "../../src/agent.ts";

const apiKey = process.env.OPENROUTER_API_KEY;
const optIn = process.env.RUN_LIVE_TESTS === "1";
const enabled = Boolean(apiKey) && optIn;
const maybe = enabled ? describe : describe.skip;

maybe("LIVE — runAgent against real OpenRouter", () => {
  it("produces a typed Result with the §14.9 contract intact", async () => {
    const result = await runAgent(
      "Reply with exactly: FINAL: hello. Do not include any other text.",
    );

    if (!result.ok) {
      process.stderr.write(
        `live agent did not pass: ${JSON.stringify(result, null, 2)}\n`,
      );
    }

    // The §14.9 contract: a typed Result, iterations recorded, tokens
    // recorded, no crash. Verifier may PASS or REJECT depending on what
    // the model said — both are valid outcomes for a live smoke. The only
    // thing we will not tolerate is the loop running away from its own
    // guards: budget-exhausted or wall-clock-exceeded are bugs in the
    // guard logic, not in the model.
    expect(["budget-exhausted", "wall-clock-exceeded"]).not.toContain(
      result.reason,
    );
    expect(result.iterations).toBeGreaterThan(0);
    expect(typeof result.totalTokens).toBe("number");
  }, 120_000);
});

if (!enabled) {
  describe("LIVE — skipped", () => {
    it("requires RUN_LIVE_TESTS=1 and OPENROUTER_API_KEY", () => {
      // eslint-disable-next-line no-console
      console.warn(
        "[live] Skipped: run `bun run test:live` (sets RUN_LIVE_TESTS=1) " +
          "with OPENROUTER_API_KEY exported.",
      );
      expect(true).toBe(true);
    });
  });
}
