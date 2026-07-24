// Acceptance criteria from §6.7.1 Table 6-4:
//   (a) Sample in O(log N); add/update are O(N) bounded by capacity (slot lookup via findIndex).
//   (b) High-reward and high-error events are surfaced more often than uniform sampling.
//   (c) Reflections persist across process restarts (file-backed state).
//   (d) Buffer eviction preserves the top-_k_ priority entries when capacity is reached.

import { describe, test, expect, beforeEach } from "bun:test";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { ExperienceBuffer, type Experience } from "./buffer.ts";

function makeExperience(overrides: Partial<Experience> = {}): Experience {
  return {
    id: randomUUID(),
    state: {},
    action: "noop",
    reward: 0,
    outcome: "success",
    priority: 1.0,
    ts: Date.now(),
    ...overrides,
  };
}

let path: string;

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), "ch06-test-"));
  path = join(dir, "buffer.json");
});

describe("§6.7 ExperienceBuffer", () => {
  test(
    "(a) sampling stays sub-linear as the buffer fills",
    () => {
      const buf = new ExperienceBuffer(1024, path);
      // Filling is deliberately untimed: `add` persists the whole buffer to disk on
      // every call, so this loop measures the filesystem, not the SumTree. Table 6-4
      // only claims O(log N) for `sample`.
      const ids: string[] = [];
      for (let i = 0; i < 1024; i++) {
        const e = makeExperience({ priority: Math.random() });
        ids.push(e.id);
        buf.add(e);
      }
      for (const id of ids) buf.updatePriority(id, Math.random());

      const start = performance.now();
      for (let i = 0; i < 1024; i++) buf.sample(8);
      const elapsed = performance.now() - start;
      // 8192 in-memory tree descents over 1024 slots. The bound is deliberately
      // loose — a smoke check for the O(log N) shape, not a microbenchmark.
      expect(elapsed).toBeLessThan(2000);
      console.log(`  ✓ (a) 8192 samples in ${elapsed.toFixed(1)}ms`);
    },
    30_000,
  );

  test("(b) high-priority entries are sampled more often than uniform", () => {
    const buf = new ExperienceBuffer(10, path);
    const lowIds = new Set<string>();
    const highIds = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const e = makeExperience({ priority: 0.1, outcome: "success" });
      lowIds.add(e.id);
      buf.add(e);
    }
    for (let i = 0; i < 5; i++) {
      const e = makeExperience({ priority: 1.0, outcome: "failure" });
      highIds.add(e.id);
      buf.add(e);
    }
    let lowCount = 0;
    let highCount = 0;
    for (let t = 0; t < 5000; t++) {
      for (const e of buf.sample(3)) {
        if (lowIds.has(e.id)) lowCount++;
        if (highIds.has(e.id)) highCount++;
      }
    }
    // priority 1.0 vs 0.1 means high should be selected ~10x more often
    expect(highCount).toBeGreaterThan(lowCount * 5);
    console.log(`  ✓ (b) high-priority sampled ${(highCount / lowCount).toFixed(1)}× more often than low`);
  });

  test("(c) reflections persist across a fresh process (file reload)", () => {
    const reflection = "remember: avoid this branch next time";
    const id = randomUUID();
    {
      const buf = new ExperienceBuffer(8, path);
      buf.add(makeExperience({ id, outcome: "failure", reflection, priority: 0.9 }));
      expect(existsSync(path)).toBe(true);
    }
    // Simulate process restart: brand new ExperienceBuffer pointed at the same file.
    const reloaded = new ExperienceBuffer(8, path);
    const list = reloaded.list();
    expect(list).toHaveLength(1);
    expect(list[0]!.id).toBe(id);
    expect(list[0]!.reflection).toBe(reflection);
    console.log("  ✓ (c) reflection persisted across process restart");
  });

  test("(d) at-capacity eviction preserves the top-k priority entries", () => {
    const buf = new ExperienceBuffer(3, path);
    // Fill with 3 entries of distinct priorities. "low" is the weakest.
    buf.add(makeExperience({ id: "low", action: "low", priority: 0.1 }));
    buf.add(makeExperience({ id: "mid", action: "mid", priority: 0.5 }));
    buf.add(makeExperience({ id: "high", action: "high", priority: 0.9 }));
    expect(buf.list().map((e) => e.id).sort()).toEqual(["high", "low", "mid"]);

    // Adding a stronger entry must evict the weakest (low), not any of the keepers.
    buf.add(makeExperience({ id: "stronger", action: "stronger", priority: 1.0 }));
    const ids1 = buf.list().map((e) => e.id);
    expect(ids1).toContain("mid");
    expect(ids1).toContain("high");
    expect(ids1).toContain("stronger");
    expect(ids1).not.toContain("low");
    expect(ids1.length).toBe(3);

    // Another stronger entry — now "mid" is the weakest and should be evicted.
    buf.add(makeExperience({ id: "strongest", action: "strongest", priority: 1.0 }));
    const ids2 = buf.list().map((e) => e.id);
    expect(ids2).toContain("high");
    expect(ids2).toContain("stronger");
    expect(ids2).toContain("strongest");
    expect(ids2).not.toContain("mid");
    expect(ids2.length).toBe(3);

    console.log("  ✓ (d) eviction always drops the lowest-priority entry, top-k preserved");
  });

  test("Zod validation rejects malformed records", () => {
    const buf = new ExperienceBuffer(4, path);
    expect(() => buf.add({ ...makeExperience(), priority: -1 })).toThrow();
    expect(() =>
      buf.add({ ...makeExperience(), outcome: "weird" as unknown as "success" }),
    ).toThrow();
    console.log("  ✓ Zod validation guards record shape");
  });
});
