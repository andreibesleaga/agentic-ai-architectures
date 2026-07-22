# Kaiban Distributed — Product Design (Summary Index)

> Companion summary for **Chapter 9** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*. This project ships substantial existing docs (`requirements/PRD.md`, 5 ADRs, an architecture folder, deployment, security, testing, research). PRODUCT.md is the **unified front-door**.

## 1. Summary

A horizontally-scalable Actor-Model runtime for multi-agent AI on JavaScript: stateful actors (Node.js processes) communicating exclusively through asynchronous messages over a pluggable **Messaging Abstraction Layer** (BullMQ/Redis or Apache Kafka), with a real-time Kanban board UI and at-least-once delivery semantics. Production-style example: `examples/global-research` — a fan-out / fan-in swarm with Search → Write → Govern → Edit phases, chaos-tested fault tolerance, and a HITL editorial gate. Clean-architecture layered repo: `domain / application / adapters / infrastructure / shared / main`.

## 2. PRD — see existing requirements/PRD.md

Canonical PRD: [`docs/requirements/PRD.md`](./requirements/PRD.md).

- **Audience.** Teams building multi-agent AI that needs to scale horizontally without giving up board-style visibility.
- **Problem.** Single-process orchestrators stall under long-running LLM calls, rate-limits, and instance preemption; tightly-coupled graphs lose in-flight state on any failure.
- **Goals.** (a) actor-model isolation (each agent in its own process); (b) pluggable broker (BullMQ/Redis or Kafka); (c) at-least-once delivery + idempotent handlers; (d) Kanban-board visibility; (e) HITL gate; (f) chaos-tested fault tolerance.
- **Non-goals.** A general-purpose actor framework (kaiban-specific); strict-consistency state (the system is AP+BASE).
- **Acceptance criteria.** See `requirements/PRD.md`; coarsely: chaos-mode 20% Searcher crash rate produces no data loss; failed tasks land in `kaiban-events-failed` DLQ; HITL gate halts editorial publish until human approval; trace context propagates end-to-end.

## 3. SPEC — see existing docs

Canonical docs:

- [`docs/architecture/`](./architecture/) — `ACTOR_MODEL.md`, `system-architecture.png`, deeper diagrams.
- [`docs/decisions/`](./decisions/) — 5 ADRs covering messaging-driver abstraction (ADR-001), BullMQ queue naming (ADR-002), KaibanJS team bridge (ADR-003), HITL editorial review (ADR-004), trace-context propagation (ADR-005).
- [`docs/api/`](./api/) — API reference.
- [`docs/deployment/`](./deployment/) — deployment manifests + bring-up.
- [`docs/security/`](./security/) — security posture + audits.
- [`docs/testing/`](./testing/) — test plans.
- [`docs/research/`](./research/) — design references.
- [`docs/KAIBANJS_INTEGRATION.md`](./KAIBANJS_INTEGRATION.md) — integration with the upstream KaibanJS.

Key concrete surfaces:

- Five canonical channels in `src/infrastructure/messaging/channels.ts`: `kaiban-agents-{agentId}`, `kaiban-events-completed`, `kaiban-events-failed`, `kaiban-state-events`, `kaiban-hitl-decisions`.
- `IMessagingDriver` interface (`src/infrastructure/messaging/interfaces.ts`) + BullMQ + Kafka implementations.
- `AgentActor` (`src/application/actor/AgentActor.ts`) — actor lifecycle (idle → working → blocked → DLQ).
- TraceContext propagation (`src/infrastructure/telemetry/TraceContext.ts`).
- Security stack: heuristic firewall, sliding-window breaker, channel signing, A2A/Board auth, token providers.

## 4. User Stories

1. *As a platform owner, I want each agent in its own process so that a crash doesn't take the whole swarm down.*
   - Given the swarm runs, when one Searcher process crashes, the other agents continue and the broker re-delivers the in-flight task to a sibling.

2. *As an operator, I want a visual Kanban board so that I can see which tasks are TODO / IN_PROGRESS / BLOCKED.*
   - Given the board is open, when a task fails the retry budget, it moves to BLOCKED with the rejection reason and the DLQ receives a `kaiban-events-failed` event.

3. *As an editorial reviewer, I want a HITL gate before publish so that no AI-written piece ships without my approval.*
   - Given the Editor agent reaches publish, when the HITL channel is hit, the task waits until `kaiban-hitl-decisions` receives `approved | rejected`.

4. *As an SRE, I want trace context end-to-end so that I can debug a request across actors and brokers.*
   - Given `traceparent` in the incoming envelope, when any handler processes it, the TraceContext propagates through every subsequent broker publish.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — global-research swarm (fan-out / fan-in).**

![Runtime](runtime.png)

**Components — clean-architecture layers.**

![Components](components.png)

Authoritative architecture diagram + write-up at [`docs/architecture/ACTOR_MODEL.md`](./architecture/ACTOR_MODEL.md) and `docs/architecture/system-architecture.png`.

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| Pluggable MAL (§9.3) | `src/infrastructure/messaging/{interfaces,bullmq-driver,kafka-driver}.ts` + `src/shared/driver-factory.ts` |
| Five canonical channels (§9.4) | `src/infrastructure/messaging/channels.ts` |
| AgentActor lifecycle (§9.5) | `src/application/actor/AgentActor.ts` |
| Fan-out / fan-in topology (§9.6) | `examples/global-research/{team-config,searcher-node,node}.ts` |
| Chaos-mode testing (§9.5) | `examples/global-research/searcher-node.ts` (chaos excerpt) |
| HITL editorial review (§9.7) | ADR-004 + `kaiban-hitl-decisions` channel |
| Trace propagation (§9.8) | `src/infrastructure/telemetry/TraceContext.ts` + ADR-005 |
| Security stack (§9.9) | `src/infrastructure/security/*` + `src/domain/security/*` |

## 7. Summary

This is the **largest, most production-shaped** example in the book. The chapter explicitly frames it as an AP+BASE system: prioritise availability and partition tolerance, lean on at-least-once delivery + idempotent handlers + broker-mediated retries — not a global lock. The repo materialises 25 manuscript snippets each carrying an explicit `._File:` callout to a real source file. Ch10 frames this swarm as a topology archetype; Ch14 instruments it; Ch15 wraps it in a network-layer compliance proxy.

## 8. References

- Manuscript: Ch9 entire (§9.3 MAL, §9.4 channels, §9.5 actors, §9.6 swarm, §9.7 HITL, §9.8 tracing, §9.9 security).
- Code: `src/` (41 TS files, hexagonal layers); `examples/{blog-team, global-research}/`; `tests/{unit, e2e}/`.
- Existing docs: `architecture/`, `decisions/` (ADR-001 to ADR-005), `requirements/PRD.md`, `api/`, `deployment/`, `security/`, `testing/`, `KAIBANJS_INTEGRATION.md`.
- Cross-chapter: Ch10 (topologies), Ch11 (A2A — kaiban-distributed federates over A2A in `infrastructure/federation/`), Ch14 (observability), Ch15 (proxy).
