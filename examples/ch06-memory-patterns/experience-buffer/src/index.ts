// CLI demo: add 10 experiences with mixed priorities, then sample to show that
// high-priority entries surface much more often than uniform random.

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { ExperienceBuffer } from "./buffer.ts";

const dir = mkdtempSync(join(tmpdir(), "ch06-buffer-"));
const buffer = new ExperienceBuffer(10, join(dir, "buffer.json"));

console.log(`\nExperience Buffer demo — capacity 10, persisting to ${dir}/buffer.json\n`);

for (let i = 0; i < 10; i++) {
  const success = i % 3 === 0;
  buffer.add({
    id: randomUUID(),
    state: { step: i },
    action: success ? "approve" : "retry",
    reward: success ? 1.0 : -1.0,
    outcome: success ? "success" : "failure",
    reflection: success ? undefined : `step ${i}: rejected, retry next time`,
    priority: success ? 0.2 : 1.0, // failures get higher replay priority
    ts: Date.now() + i,
  });
}

console.log(`Stored ${buffer.size()} experiences.\n`);

const counts = new Map<string, number>();
const trials = 1000;
for (let t = 0; t < trials; t++) {
  for (const e of buffer.sample(3)) {
    counts.set(e.id, (counts.get(e.id) ?? 0) + 1);
  }
}

console.log(`Sampling 3 records × ${trials} trials. Selection counts (top 5 by frequency):`);
const sorted = [...counts.entries()]
  .map(([id, n]) => ({ id, n, exp: buffer.list().find((e) => e.id === id)! }))
  .sort((a, b) => b.n - a.n);
for (const row of sorted.slice(0, 5)) {
  console.log(`  ${row.exp.outcome.padEnd(8)} priority=${row.exp.priority.toFixed(2)}  selected=${row.n}× (${row.exp.reflection ?? "—"})`);
}

console.log(`\nObservation: failures (priority 1.0) are replayed ~${(1.0 / 0.2).toFixed(0)}× more often than successes (priority 0.2).`);
