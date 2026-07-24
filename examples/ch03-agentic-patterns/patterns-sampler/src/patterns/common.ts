/**
 * Shared contract for the eight pattern demos. Each file exports:
 *   - `run(llm, opts?)` — executes one fixed scenario, prints a trace, resolves
 *     to a {@link PatternResult} whose `data` carries the pattern-specific,
 *     test-checkable outcome.
 *   - `script` — the ordered MockLlm reply queue that reproduces the scenario.
 *   - pure helper(s) — the load-bearing logic, exported for unit tests.
 */
import { type Clock, realClock, Tracer, type TraceLine } from "../trace.ts";

export interface RunOpts {
  /** Injected clock (tests pass a FakeClock). Defaults to a monotonic clock. */
  clock?: Clock;
  /** When true, record the trace without printing (tests). */
  silent?: boolean;
}

export interface PatternResult<D = unknown> {
  /** Human title, e.g. "01 · Five-Step Loop (§3.2.1)". */
  title: string;
  /** One-line outcome for the top-level runner. */
  summary: string;
  /** The recorded trace lines. */
  lines: TraceLine[];
  /** Number of LLM calls the demo made. */
  calls: number;
  /** Pattern-specific outcome the tests assert on. */
  data: D;
}

/** Build the tracer + clock a `run()` uses, honoring RunOpts. */
export function runtime(opts?: RunOpts): { tracer: Tracer; clock: Clock } {
  return {
    tracer: new Tracer(opts?.silent ?? false),
    clock: opts?.clock ?? realClock,
  };
}
