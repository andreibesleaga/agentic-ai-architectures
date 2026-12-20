// Fault-injection measurement for validation-reasoning-loop. Run through scripts/measure.sh at the
// repository root. Prints one Markdown table row per scenario on stdout.

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExperienceBuffer } from "../../src/buffer.ts";
import { runReasoningLoop } from "../../src/loop.ts";
import { makeLlmProposer } from "../../src/propose.ts";
import { dispatch, REQUIRED_TOOLS } from "../../src/tools.ts";
import { FAULTS, faultyFetch, seededSchedule, type Entry } from "./fault-stub.ts";

const RUNS = 50;
const EXAMPLE = "validation-reasoning-loop";

type Scenario = { name: string; schedule: (seed: number) => Entry[] };

const scenarios: Scenario[] = [
  { name: "none", schedule: () => [] },
  ...FAULTS.map((f) => ({ name: f, schedule: (): Entry[] => [f] })),
  { name: "mixed 30 %", schedule: (seed: number) => seededSchedule(seed, 10, 0.3) },
];

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

const realFetch = globalThis.fetch;
const dir = mkdtempSync(join(tmpdir(), "ch07-measure-"));
const rows: string[] = [];

for (const sc of scenarios) {
  let finished = 0;
  let calls = 0;
  const times: number[] = [];
  for (let seed = 1; seed <= RUNS; seed++) {
    const stub = faultyFetch(sc.schedule(seed));
    globalThis.fetch = stub;
    const buffer = new ExperienceBuffer(32, join(dir, `${seed}.json`));
    const t0 = performance.now();
    try {
      const r = await runReasoningLoop("measure goal", {
        propose: makeLlmProposer("fake-key", "some/model"),
        dispatch,
        buffer,
        required: [...REQUIRED_TOOLS],
      });
      if (r.ok && r.plan.steps.length > 0) finished++; // an accepted, non-empty plan is the answer
    } catch {
      // an error reached the caller: not a finished run
    }
    times.push(performance.now() - t0);
    calls += stub.served.length;
  }
  rows.push(
    `| ${EXAMPLE} | ${sc.name} | ${RUNS} | ${finished} | ${(calls / RUNS).toFixed(2)} | ${median(times).toFixed(2)} |`,
  );
}
globalThis.fetch = realFetch;
console.log(rows.join("\n"));
