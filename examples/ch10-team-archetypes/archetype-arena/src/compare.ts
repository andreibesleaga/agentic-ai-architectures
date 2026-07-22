/**
 * The arena (§10.5-style comparison protocol, single-trial substrate).
 *
 * Runs all four archetypes over the *same* ticket batch, each with a fresh
 * `MetricsCollector`, and prints the metrics table. The point isn't to crown a
 * winner — it's to make §10.4's "no archetype dominates" concrete: read across
 * the row and you can see hierarchical's coordination overhead, consensus's 3x
 * resolution cost, round-robin's zero coordination, and the blackboard's
 * round-based bidding chatter.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Arena: for spec in ARCHETYPES[hierarchical,consensus,roundrobin,blackboard]:
 *   makeLlm(spec.script()) + fresh MetricsCollector ─▶ spec.run(llm,tickets,m)
 * renderTable reads each Metrics: wallMs · llmCalls · coordCalls · totalTokens ·
 *   ticketsResolved   (resolveCalls = llmCalls − coordCalls)
 * Same ticket batch across all four → the coord-vs-resolve split is comparable.
 */
import { systemClock, type Clock } from "./trace.ts";
import { makeLlm } from "./llm.ts";
import { MetricsCollector, type Metrics } from "./metrics.ts";
import { TICKETS, type Ticket } from "./tickets.ts";
import type { ArchetypeResult } from "./archetype.ts";
import { runHierarchical, hierarchicalScript } from "./archetypes/hierarchical.ts";
import { runConsensus, consensusScript } from "./archetypes/consensus.ts";
import { runRoundRobin, roundRobinScript } from "./archetypes/round-robin.ts";
import { runBlackboard, blackboardScript } from "./archetypes/blackboard.ts";

export interface ArchetypeSpec {
  key: "hierarchical" | "consensus" | "roundrobin" | "blackboard";
  name: string;
  script: () => string[];
  run: (llm: ReturnType<typeof makeLlm>, tickets: Ticket[], m: MetricsCollector) => Promise<ArchetypeResult>;
}

export const ARCHETYPES: ArchetypeSpec[] = [
  { key: "hierarchical", name: "hierarchical", script: hierarchicalScript, run: runHierarchical },
  { key: "consensus", name: "consensus", script: consensusScript, run: runConsensus },
  { key: "roundrobin", name: "round-robin", script: roundRobinScript, run: runRoundRobin },
  { key: "blackboard", name: "blackboard", script: blackboardScript, run: runBlackboard },
];

export async function runAll(
  tickets: Ticket[] = TICKETS,
  clock: Clock = systemClock,
): Promise<ArchetypeResult[]> {
  const results: ArchetypeResult[] = [];
  for (const spec of ARCHETYPES) {
    const llm = makeLlm(spec.script());
    const metrics = new MetricsCollector(spec.name, clock);
    results.push(await spec.run(llm, tickets, metrics));
  }
  return results;
}

export function renderTable(results: ArchetypeResult[]): string {
  const header =
    "| Archetype    | wall ms | LLM calls | coord calls | tokens | tickets resolved |";
  const rule =
    "| ------------ | ------- | --------- | ----------- | ------ | ---------------- |";
  const rows = results.map((r) => {
    const m: Metrics = r.metrics;
    return (
      `| ${r.name.padEnd(12)} | ${String(Math.round(m.wallMs)).padStart(7)} | ` +
      `${String(m.llmCalls).padStart(9)} | ${String(m.coordCalls).padStart(11)} | ` +
      `${String(m.totalTokens).padStart(6)} | ${String(m.ticketsResolved).padStart(16)} |`
    );
  });
  return [header, rule, ...rows].join("\n");
}

const CLOSING_NOTE = `
Reading the table (§10.4 — no archetype dominates):
  • hierarchical → every ticket costs a classify + a QA coordination call: the
    supervisor is the debuggable single arbitration point AND the bottleneck.
  • consensus    → ~3x the resolution calls (three proposals per ticket) buys
    robustness on the contested ticket (T4) — accuracy under dispute, at a cost.
  • round-robin  → zero coordination calls (dispatch has no LLM): peak throughput,
    but the generalist's T4 answer is weaker — no specialisation.
  • blackboard   → coordination scales with rounds x specialists (the bidding
    chatter); great emergent fit, but note the maxRounds hard stop that exists
    only because self-terminating swarms are hard.

Extending to the full §10.5 protocol: repeat this single trial N times and
average; add a strictly-sequential workload (where hierarchical's serialisation
stops being a handicap); and add an output-quality judge so "tickets resolved"
becomes "tickets resolved *well*". This file is the substrate that protocol runs on.`;

export async function compare(clock: Clock = systemClock): Promise<ArchetypeResult[]> {
  const results = await runAll(TICKETS, clock);
  console.log(renderTable(results));
  console.log(CLOSING_NOTE);
  return results;
}
