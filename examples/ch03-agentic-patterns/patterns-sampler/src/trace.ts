/**
 * Trace helper (ch03 §1.2) — numbered, aligned step printer plus an injectable
 * {@link Clock}. Production uses `performance.now`; tests inject a fixed fake so
 * NO assertion ever depends on the wall clock (§6.6). `Date.now()` appears
 * nowhere in this project's logic or tests.
 */

export interface Clock {
  /** Monotonic milliseconds. */
  now(): number;
}

/** Production clock — monotonic, not wall-clock. */
export const realClock: Clock = { now: () => performance.now() };

/** Deterministic clock for tests: advances by a fixed step each call. */
export class FakeClock implements Clock {
  private t: number;
  constructor(
    start = 0,
    private readonly step = 10,
  ) {
    this.t = start;
  }
  now(): number {
    const cur = this.t;
    this.t += this.step;
    return cur;
  }
}

/** A collected trace line, kept so callers/tests can inspect the run. */
export interface TraceLine {
  n: number;
  step: string;
  detail?: unknown;
}

function render(detail: unknown): string {
  if (detail === undefined) return "";
  if (typeof detail === "string") return detail;
  return JSON.stringify(detail);
}

/**
 * A tracer: `trace(step, detail?)` prints `[ 3] critic    {"score":78}` with a
 * left-padded index and a right-padded step label, and records the line. Silent
 * mode (used by tests) records without printing.
 */
export class Tracer {
  readonly lines: TraceLine[] = [];
  private n = 0;
  constructor(private readonly silent = false) {}

  trace(step: string, detail?: unknown): void {
    this.n += 1;
    this.lines.push({ n: this.n, step, detail });
    if (this.silent) return;
    const idx = String(this.n).padStart(2, " ");
    const label = step.padEnd(18, " ");
    const body = render(detail);
    console.log(`[${idx}] ${label}${body}`.trimEnd());
  }
}

/** Convenience: a `(step, detail?) => void` bound to a fresh tracer. */
export function makeTrace(silent = false): {
  trace: (step: string, detail?: unknown) => void;
  tracer: Tracer;
} {
  const tracer = new Tracer(silent);
  return { trace: (s, d) => tracer.trace(s, d), tracer };
}
