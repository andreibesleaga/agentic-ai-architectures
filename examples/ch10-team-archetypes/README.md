# Chapter 10 — Team Archetypes

Companion examples for Chapter 10 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

The chapter's central move: **pick the topology to match the workload, not the other way round.** It maps the four canonical multi-agent topologies onto real workloads and gives the empirical protocol (§10.5) for choosing between them. This directory ships a runnable arena that materialises all four side by side; the full theory lives in the book chapter.

## Runnable: [`archetype-arena/`](archetype-arena/)

One shared workload — a batch of four support tickets, each chosen to favor a different topology — run through **all four archetypes**, with a per-run metrics table (wall-clock, LLM calls, coordination calls, tokens, tickets resolved) so §10.4's "no archetype dominates" claim is measured, not asserted. Zero framework; offline-deterministic by default (scripted mock), live via `OPENROUTER_API_KEY`.

```bash
cd archetype-arena/
bun install
bun run dev                       # compare: all four archetypes + metrics table
bun run src/index.ts consensus    # a single archetype
bun test                          # offline, deterministic, no key needed
```

| Archetype | § | Demo | Strengths | Weaknesses |
| --------- | - | ---- | --------- | ---------- |
| **Hierarchical / Boss-Worker** | 10.1 | [`hierarchical.ts`](archetype-arena/src/archetypes/hierarchical.ts) | Easy to debug/secure; one arbitration point | Supervisor is bottleneck + single point of failure |
| **Consensus / Voting** | 10.1 | [`consensus.ts`](archetype-arena/src/archetypes/consensus.ts) | Robust to single-agent error and outlier hallucinations | Token-expensive (measured: ~3× calls); ties need a moderator |
| **Round-Robin / Dispatcher** | 10.1 | [`round-robin.ts`](archetype-arena/src/archetypes/round-robin.ts) | Even load, cheap to scale, zero-cost dispatch | No shared state, no specialisation |
| **Peer-to-Peer / Blackboard** | 10.1 | [`blackboard.ts`](archetype-arena/src/archetypes/blackboard.ts) | Emergent task-fit via confidence bidding | Hard to terminate — needs a hard round cap |

The arena doubles as a miniature **§10.5 empirical comparison protocol**: same workload, per-trial metrics, honest failure modes. The [arena README](archetype-arena/README.md) explains each metrics column (including *coordination calls* — the overhead tokens that don't produce customer-facing output) and how to extend the run to the full protocol (N trials, a strictly-sequential workload, quality judging).

## Theory in brief

| § | Topic | One-liner |
| - | ----- | --------- |
| 10.2.1 | Contractor Paradigm | Supervisor "subcontracts" to a worker pool with structured deliverable contracts |
| 10.2.2 | Diamond / Response-Mixer / Adaptive Loop | Composed patterns from an automotive case study: planner fans out, mixer synthesises |
| 10.3.1 | Two routing layers | *Task* routing (which agent) sits above *model* routing (which model per step) — don't conflate |
| 10.3.2 | Router gateways | Provider gateways (OpenRouter/LiteLLM) route *model* calls on difficulty/cost/latency; MCP and A2A are the separate tool/agent layer |
| 10.3.3 | Hybrid SLM swarms | Small fast model for the 80%, frontier only when needed — the only cost-flat scaling |
| 10.4 | Empirical landscape | Hierarchical wins debuggability, P2P creativity, round-robin throughput, consensus contested accuracy |
| 10.5 | Comparison protocol | Same workload, both teams, capture latency/tokens/coordination/quality/failure mode per trial |

## Production-scale materialisations

The arena is the four topologies at teaching scale; the same shapes at production scale live in adjacent chapters:

| Topology | Where to look |
| -------- | ------------- |
| Hierarchical supervisor + workers | [`ch01-landscape/customer-support/`](../ch01-landscape/customer-support/) |
| Hierarchical Kanban with HITL | [`ch08-kanban-pattern/multi-agent-etl/`](../ch08-kanban-pattern/multi-agent-etl/) |
| Distributed actor-mesh (P2P-leaning) | [`ch09-distributed-actor-model/kaiban-distributed/`](../ch09-distributed-actor-model/kaiban-distributed/) |
| A2A handoff across orgs (P2P-leaning) | [`ch11-a2a-protocol/concierge-vendor/`](../ch11-a2a-protocol/concierge-vendor/) |
