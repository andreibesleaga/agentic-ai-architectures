/**
 * End-to-end arena run: all four archetypes over the same batch, deterministic.
 */
import { test, expect, describe } from "bun:test";
import { runAll, renderTable } from "../src/compare.ts";
import { TICKETS } from "../src/tickets.ts";
import { FakeClock } from "../src/trace.ts";

// A stepping clock: every now() advances 10ms, so wall ms is deterministic and
// strictly positive for every run regardless of how many times it is sampled.
function steppingClock() {
  const times = Array.from({ length: 64 }, (_, i) => i * 10);
  return new FakeClock(times);
}

describe("compare — the arena", () => {
  test("all four archetypes run and resolve every ticket", async () => {
    const results = await runAll(TICKETS, steppingClock());
    expect(results.map((r) => r.name)).toEqual([
      "hierarchical",
      "consensus",
      "round-robin",
      "blackboard",
    ]);
    for (const r of results) {
      expect(r.metrics.ticketsResolved).toBe(TICKETS.length);
      expect(r.unclaimed).toEqual([]);
    }
  });

  test("renderTable emits four archetype rows", async () => {
    const results = await runAll(TICKETS, steppingClock());
    const table = renderTable(results);
    const dataRows = table
      .split("\n")
      .filter((l) => l.startsWith("|") && !l.includes("Archetype") && !l.includes("---"));
    expect(dataRows).toHaveLength(4);
    expect(table).toContain("hierarchical");
    expect(table).toContain("blackboard");
  });

  test("consensus records at least 3x hierarchical's per-ticket resolution calls", async () => {
    const results = await runAll(TICKETS, steppingClock());
    const hierarchical = results.find((r) => r.name === "hierarchical")!;
    const consensus = results.find((r) => r.name === "consensus")!;
    expect(consensus.metrics.resolveCalls).toBeGreaterThanOrEqual(
      3 * hierarchical.metrics.resolveCalls,
    );
  });

  test("round-robin has zero coordination calls; hierarchical and blackboard have many", async () => {
    const results = await runAll(TICKETS, steppingClock());
    const by = Object.fromEntries(results.map((r) => [r.name, r.metrics]));
    expect(by["round-robin"]!.coordCalls).toBe(0);
    expect(by["hierarchical"]!.coordCalls).toBeGreaterThan(0);
    expect(by["blackboard"]!.coordCalls).toBeGreaterThan(0);
  });
});
