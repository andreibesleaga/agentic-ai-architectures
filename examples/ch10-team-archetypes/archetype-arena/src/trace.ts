/**
 * Trace helper + injectable clock (ch10 §10.x runnable).
 *
 * `trace()` prints aligned, numbered steps so an offline run reads as a story.
 * `Clock` is the only source of "now" in the codebase — production uses
 * `performance.now`, tests inject a `FakeClock` with fixed timestamps, so no
 * assertion ever depends on the wall clock.
 */

export interface Clock {
  now(): number;
}

/** Production clock — monotonic milliseconds. */
export const systemClock: Clock = {
  now: () => performance.now(),
};

/**
 * Deterministic clock for tests. Returns the scripted timestamps in order; once
 * the script is exhausted it repeats the final value (so a run that calls
 * `now()` more often than expected still never throws or drifts).
 */
export class FakeClock implements Clock {
  private i = 0;
  constructor(private readonly times: number[]) {
    if (times.length === 0) throw new Error("FakeClock needs at least one timestamp");
  }
  now(): number {
    const t = this.times[Math.min(this.i, this.times.length - 1)]!;
    this.i++;
    return t;
  }
}

let counter = 0;

/** Reset the step counter — call at the start of each run for clean numbering. */
export function resetTrace(): void {
  counter = 0;
}

/** Print an aligned, numbered trace step: `[3] critic  score=78`. */
export function trace(step: string, detail?: unknown): void {
  // Keep `bun test` output readable — bun sets NODE_ENV=test.
  if (process.env.NODE_ENV === "test") return;
  counter += 1;
  const n = `[${counter}]`.padEnd(5);
  const label = step.padEnd(22);
  const suffix =
    detail === undefined
      ? ""
      : typeof detail === "string"
        ? detail
        : JSON.stringify(detail);
  console.log(`${n}${label}${suffix}`.trimEnd());
}
