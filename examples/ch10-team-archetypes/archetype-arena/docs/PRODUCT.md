# archetype-arena — Product Design

> Companion document for **Chapter 10 §10.4/§10.5** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*. The project's `README.md` already carries the archetype-by-archetype breakdown and the run/test instructions; this PRODUCT.md is the unified product view.

## 1. Summary

Four canonical multi-agent team topologies — **hierarchical** (boss-worker), **consensus** (voting), **round-robin** (dispatcher), **blackboard** (peer-to-peer swarm) — run over the *same* four-ticket support-triage batch, each wrapped in a fresh `MetricsCollector`, so §10.4's central claim ("no archetype dominates") becomes a metrics table you can read across instead of a slide you take on faith. Every archetype is built from one primitive, `makeAgent().ask()` — a single LLM call, JSON-in-text parsed and zod-validated at the boundary, with a typed-error-fed-back retry-once. Offline by default (`MockLlm`, a deterministic scripted queue, no API key); the same code path swaps to `OpenRouterLlm` (`google/gemini-2.5-flash`) when `OPENROUTER_API_KEY` is set.

## 2. PRD — see README.md

The archetype table, the shared workload rationale, and the run/test instructions live in [`../README.md`](../README.md). Summary:

- **Audience.** A reader of Chapter 10 comparing team topologies hands-on; the production target is any Bun/Node service picking a coordination pattern for an LLM-backed ticket triage workload.
- **Goals.** Run the same four support tickets through all four archetypes; make each archetype's coordination-vs-resolution cost visible in one metrics table; keep the whole thing offline-deterministic by default.
- **Non-goals.** Multi-trial statistical averaging, a strictly-sequential workload, and an LLM-as-judge quality pass — all named as the extension path to the full §10.5 protocol, not built here.
- **Acceptance criteria.** (a) all four archetypes resolve all four tickets offline against `MockLlm`; (b) the metrics table reports wall ms / LLM calls / coordination calls / tokens / tickets resolved per archetype; (c) tests pass without an API key via `MockLlm` + `FakeClock`; (d) the same `run(llm, tickets, metrics)` signature works unmodified against a live `OpenRouterLlm`.

## 3. SPEC — Functional & Non-Functional

**Functional**

- `src/agent.ts` — `makeAgent(role, systemPrompt, llm)`: one LLM call, JSON parse + zod `safeParse`, retry-once with the typed error fed back.
- `src/llm.ts` — the LLM seam: `Llm` interface, `MockLlm` (ordered script queue), `OpenRouterLlm` (`openai` SDK against OpenRouter), `makeLlm()` selection point.
- `src/archetypes/hierarchical.ts` — supervisor classifies → delegates to specialist → drafts → supervisor QA.
- `src/archetypes/consensus.ts` — three generalists propose independently → majority vote on category → moderator breaks a 3-way tie.
- `src/archetypes/round-robin.ts` — LLM-free deterministic dispatch (`ticket i → worker i mod N`) → workers resolve in parallel.
- `src/archetypes/blackboard.ts` — shared board; each round every specialist bids `{ticketId, confidence}`; highest confident bid claims + resolves; `MAX_ROUNDS = 6` hard stop.
- `src/metrics.ts` — `MetricsCollector`: wall ms (injected `Clock`), LLM calls, coordination calls, prompt/completion tokens, distinct tickets resolved.
- `src/tickets.ts` — the shared four-ticket fixture (`T1`..`T4`) + the `TicketResolution` zod schema every archetype must produce.
- `src/compare.ts` — runs all four archetypes over the same batch, renders the metrics table + a closing note mapping rows back to §10.4.
- `src/index.ts` — CLI entry: `compare` (default) or a single archetype with a readable step trace.

**Non-functional**

- Strict TS; Bun runtime; tests via `bun test`.
- Zod (3.25.76) for the `TicketResolution` / classification / vote / bid schemas.
- Deterministic parallelism: `MockLlm.complete()` shifts its script queue synchronously, so even `Promise.all` fan-out (consensus's 3 voters, round-robin's 3 workers) consumes canned responses in call order — offline runs are exactly reproducible.
- No framework (no LangGraph / Agents SDK equivalent) — the four archetypes are plain control flow over one visible LLM call, which is the point being taught.

**Out-of-scope**

- Multi-trial averaging, a strictly-sequential workload, and an LLM-as-judge quality pass (§10.5 extensions — see README "Extending to the §10.5 protocol").

## 4. User Stories

1. *As a Chapter 10 reader, I want to see all four team archetypes run over one identical workload so that "no archetype dominates" is something I can verify, not just read.*
   - Given the same four tickets (`T1`..`T4`), when `compare` runs, each archetype produces a full resolution set and its own row in the metrics table.

2. *As an engineer choosing a coordination pattern, I want the coordination-vs-resolution cost split visible so that I can see what "supervisor bottleneck" or "3x token cost" actually costs in calls and tokens.*
   - Given `MetricsCollector.record(usage, kind, calls)` tags every call as `"coord"` or `"resolve"`, when a run finishes, `coordCalls` and `resolveCalls` (`llmCalls − coordCalls`) are both in the snapshot.

3. *As a test author, I want every archetype fully exercisable offline so that CI never depends on a live model or the wall clock.*
   - Given `MockLlm` is a deterministic ordered script and `FakeClock` returns scripted timestamps, when `bun test tests/` runs, all archetype and compare assertions pass with zero network calls.

4. *As a developer extending this to a live run, I want the exact same code path to work against a real model so that "offline vs live" is a config flip, not a rewrite.*
   - Given `OPENROUTER_API_KEY` is set, when `makeLlm(script)` is called, it returns an `OpenRouterLlm` instead of a `MockLlm` and every archetype's `run()` signature is unchanged.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — one compare run.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| The agent primitive (single call + parse + retry-once) | `src/agent.ts` — `makeAgent().ask()` |
| The LLM seam / offline-live swap | `src/llm.ts` — `Llm`, `MockLlm`, `OpenRouterLlm`, `makeLlm()` |
| Hierarchical / Boss-Worker (§10.1 row 1) | `src/archetypes/hierarchical.ts` |
| Consensus / Voting (§10.1 row 2) | `src/archetypes/consensus.ts` |
| Round-Robin / Dispatcher (§10.1 row 3) | `src/archetypes/round-robin.ts` |
| Peer-to-Peer / Blackboard (§10.1 row 4) | `src/archetypes/blackboard.ts` |
| Metrics capture (§10.5 "metrics to capture per trial") | `src/metrics.ts` — `MetricsCollector` |
| The shared workload + output contract | `src/tickets.ts` — `TICKETS`, `TicketResolution` |
| The §10.5 comparison protocol substrate | `src/compare.ts` — `runAll`, `renderTable`, `compare` |
| CLI entry / trace | `src/index.ts`, `src/trace.ts` |
| Acceptance harness | `tests/{archetypes,compare,metrics}.test.ts`, `tests/live/smoke.test.ts` |

## 7. Summary

This project is the **runnable comparison substrate** for §10.4–§10.5 — four independent archetype modules sharing one agent primitive, one LLM seam, and one metrics contract, so the trade-offs Chapter 10 names in prose (supervisor bottleneck, 3x consensus cost, zero-coordination dispatch, bidding chatter) fall directly out of a table instead of being asserted. It is deliberately a single-trial substrate: `compare.ts`'s closing note names the exact three extensions (N-trial averaging, a sequential workload, an LLM-as-judge pass) that turn it into the full §10.5 empirical protocol. Ch14's `observable-agent` shows what the *same* single-call-plus-validation primitive looks like once OTel spans, budget guardrails, and a Verifier Agent are added around it.

## 8. References

- Manuscript: Ch10 §10.1 (the four archetypes), §10.4 (no archetype dominates), §10.5 (empirical comparison protocol).
- Code: `src/{agent,archetype,compare,index,llm,metrics,tickets,trace}.ts`; `src/archetypes/{hierarchical,consensus,round-robin,blackboard}.ts`; `tests/`.
- External: `openai` (OpenRouter's OpenAI-compatible API), `zod`.
- Cross-chapter: Ch3 (Reflection / Evaluator-Optimizer, the shape `agent.ts`'s retry-once borrows from); Ch14 (`observable-agent`, the same single-call primitive with OTel + guardrails + a Verifier Agent added).
- Ports: Python replica at `agentic-ai-python/examples/ch10-team-archetypes/archetype-arena`; PHP replica at `agentic-ai-php/examples/ch10-team-archetypes/archetype-arena`.
