# Chapter 10 — Team Archetypes

Notes for Chapter 10 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

Chapter 10 is a **theory chapter**: it maps the **four canonical multi-agent topologies** onto real workloads and gives the empirical comparison protocol for picking between them. There is no runnable in this folder by design — the topologies it describes are already materialised in adjacent chapters (Ch 1 customer-support for hierarchical, Ch 8 for kanban-style supervision, Ch 9 for distributed peer-to-peer, Ch 11 for A2A peer-to-peer). This README mirrors the chapter outline.

---

## §10.1 The four core archetypes

| Archetype | Shape | Strengths | Weaknesses |
| --------- | ----- | --------- | ---------- |
| **Hierarchical / Boss-Worker** | Supervisor at the top hands work down; workers report up. | Easy to debug; easy to secure; one arbitration point. | Supervisor is a bottleneck and a single point of failure. |
| **Consensus / Voting** | All agents propose; a vote decides. | Robust to single-agent error; resistant to outlier hallucinations. | Token-expensive; can deadlock on tied votes. |
| **Round-Robin / Dispatcher** | A dispatcher assigns tasks across a flat pool of workers. | Even load distribution; cheap to scale. | Workers don't share state; no specialisation. |
| **Peer-to-Peer / Swarm (Blackboard)** | Agents share a common workspace; whoever fits the task speaks up. | Great for creative collaboration and emergent solutions. | Hard to terminate; prone to circular conversations without a speaker-selection rule. |

The chapter's central pedagogical move: **pick the topology to match the workload**, not the other way round.

## §10.2 Applied enterprise architectures

- **Contractor Paradigm** (§10.2.1) — a supervisor agent "subcontracts" out to a worker pool with structured deliverable contracts. Used widely in compliance-heavy enterprise pipelines.
- **Diamond, Response-Mixer, Adaptive Loop** (§10.2.2) — three composed patterns from a real automotive case study, where a planner fans out to specialist agents and a mixer synthesises the responses.

## §10.3 Model routing and hybrid SLM swarms

- **§10.3.1 Two routing layers** — *task routing* (which agent gets the task) sits above *model routing* (which model the agent uses for *this* step). Conflating them is a common mistake.
- **§10.3.2 Agentic LLM router gateways** — production-grade routers exposed as MCP / A2A servers; route on difficulty, cost, or latency budget per request.
- **§10.3.3 Why this matters for the team** — hybrid SLM swarms (small fast model for the 80% of tasks; frontier model only when needed) are the only architecture that keeps cost flat as the team scales.

## §10.4 The empirical performance landscape

A controlled comparison of the four archetypes across cost, latency, success rate, and failure-mode profile. The takeaway is that **no archetype dominates across all dimensions** — hierarchical wins on debuggability, peer-to-peer wins on creativity, round-robin wins on throughput, consensus wins on factual accuracy under contested inputs.

## §10.5 Empirical comparison protocol: hierarchical vs peer-to-peer

§10.5 lays out the **methodology** for comparing two teams on the same workload — workload design (parallelisable vs strictly sequential), how each team is composed, the metrics to capture per trial (wall-clock latency, total tokens, coordination tokens, output quality, failure mode), and how to read the results. It is theory + protocol, not a runnable harness; the topologies it describes are already materialised in adjacent chapters and can be wired into the protocol below as substrates.

| Topology | Where to look |
| -------- | ------------- |
| Hierarchical supervisor + workers | [`ch01-landscape/customer-support/`](../ch01-landscape/customer-support/) (real hand-off triage) |
| Hierarchical Kanban with HITL | [`ch08-kanban-pattern/multi-agent-etl/`](../ch08-kanban-pattern/multi-agent-etl/) |
| Distributed actor-mesh (peer-to-peer leaning) | [`ch09-distributed-actor-model/kaiban-distributed/`](../ch09-distributed-actor-model/kaiban-distributed/) |
| A2A handoff across orgs (peer-to-peer leaning) | [`ch11-a2a-protocol/concierge-vendor/`](../ch11-a2a-protocol/concierge-vendor/) |

