/**
 * Fault-injection measurement for research-loop. Run through scripts/measure.sh
 * at the repository root, which passes the output path and the date.
 * Prints one Markdown table row per scenario on stdout.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runLoop, setClient, resetClient, setClock } from "../../src/loop.ts";
import { FAULTS, faultyClient, seededSchedule } from "./fault-stub.ts";
import type { Entry } from "./fault-stub.ts";

const RUNS = 50;
const EXAMPLE = "research-loop";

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

const log = console.log;
console.log = () => {}; // the loop logs every step; the table is the only output
setClock(() => 0);
const dir = mkdtempSync(join(tmpdir(), "rl-measure-"));
process.env.CHECKPOINT_DIR = dir;

const rows: string[] = [];
for (const sc of scenarios) {
  let finished = 0;
  let calls = 0;
  const times: number[] = [];
  for (let seed = 1; seed <= RUNS; seed++) {
    const client = faultyClient(sc.schedule(seed));
    setClient(client);
    const t0 = performance.now();
    try {
      const answer = await runLoop(`m-${sc.name.replace(/\W+/g, "_")}-${seed}`, "Measure the loop");
      if (answer.trim().length > 0) finished++; // a cut-off text counts, an empty one does not
    } catch {
      // an error reached the caller: not a finished run
    }
    times.push(performance.now() - t0);
    calls += client.served.length;
  }
  rows.push(
    `| ${EXAMPLE} | ${sc.name} | ${RUNS} | ${finished} | ${(calls / RUNS).toFixed(2)} | ${median(times).toFixed(2)} |`,
  );
}
resetClient();
rmSync(dir, { recursive: true, force: true });
console.log = log;
console.log(rows.join("\n"));
