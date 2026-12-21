# archetype-arena

Runnable companion for **Chapter 10 — Team Archetypes** of *Agentic AI
Architectures: Multi-Agent System Patterns with TypeScript* (Andrei N. Besleaga,
Wiley, First Edition).

The four canonical multi-agent topologies from §10.1 — **hierarchical**,
**consensus**, **round-robin**, **blackboard** — all run on **one shared
ticket-triage workload**, each wrapped in a `MetricsCollector`, so §10.4's
central claim ("no archetype dominates") stops being a slide and becomes a
table you can read across.

Everything is offline-deterministic by default (a scripted `MockLlm`, no API
key required); setting `OPENROUTER_API_KEY` switches the *same code* to live
calls against OpenRouter.

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **archetype-arena**.

![Screenshot](./docs/screenshot.png)

## Architecture

**Context** — developer → CLI → the four archetype runners → the shared agent primitive → the LLM seam → `MockLlm` (offline) or `OpenRouterLlm` (live).

![Context](./docs/context.png)

**Components** — the shared ticket fixture and agent primitive feeding all four archetype modules, each reporting into `MetricsCollector`, all rolled up by `compare`.

![Components](./docs/components.png)

**Runtime** — one `compare` run: for each archetype, a fresh `MetricsCollector`, then the archetype's own resolution shape (hierarchical's classify→delegate→QA, consensus's propose→vote, round-robin's rotation, blackboard's bid rounds→claim), ending in the metrics table.

![Runtime](./docs/runtime.png)

## What it demonstrates

| Archetype | File | Shape (§10.1) | Strengths | Weaknesses | Real-world use |
| --------- | ---- | ------------- | --------- | ---------- | -------------- |
| **Hierarchical / Boss-Worker** | [`src/archetypes/hierarchical.ts`](src/archetypes/hierarchical.ts) | Supervisor classifies + delegates down; workers report up; supervisor QAs. | Easy to debug/secure; one arbitration point. | Supervisor is a bottleneck + SPOF — it touches every ticket. | Compliance triage, tiered support desks, the Contractor Paradigm (§10.2.1). |
| **Consensus / Voting** | [`src/archetypes/consensus.ts`](src/archetypes/consensus.ts) | Three generalists each propose; majority category wins; a tie calls a moderator. | Robust to a single agent's error; strong on contested inputs. | ~3× token/resolution cost; can deadlock on ties. | High-stakes classification, medical/legal second-opinion panels, fraud review. |
| **Round-Robin / Dispatcher** | [`src/archetypes/round-robin.ts`](src/archetypes/round-robin.ts) | Deterministic rotation deals tickets across a flat worker pool; **no LLM in dispatch**. | Even load, cheapest coordination, trivially scalable. | No shared state, no specialisation (weaker on hard tickets). | Bulk document processing, first-line deflection, embarrassingly-parallel batches. |
| **Peer-to-Peer / Swarm (Blackboard)** | [`src/archetypes/blackboard.ts`](src/archetypes/blackboard.ts) | Shared board; each round every specialist bids `{ticketId, confidence}`; highest bid claims + resolves. | Emergent fit — whoever is most confident speaks up. | Hard to terminate; needs a speaker-selection rule + a hard round cap. | Open-ended research, incident war-rooms, creative brainstorming swarms. |

The shared workload is four tickets ([`src/tickets.ts`](src/tickets.ts)), each
picked so a different archetype shines: a trivial password reset (T1), a hard
API-500 with a stack trace (T2), a clear-cut double-charge (T3), and a contested
"fix-it-or-I-cancel" churn threat (T4).

Every archetype produces the same contract per ticket — a zod-validated
`TicketResolution { ticketId, category, priority, draftReply }` — parsed as
**JSON-in-text with `safeParse` at the boundary** (not native tool-calling), so
the offline mock stays a plain string queue.

## Module layout

```
src/
├── llm.ts                    # the LLM seam — Llm, MockLlm, OpenRouterLlm, makeLlm
├── agent.ts                  # makeAgent() — one LLM call + zod safeParse + retry-once
├── tickets.ts                # the shared four-ticket workload + TicketResolution schema
├── archetype.ts               # shared ArchetypeResult / Resolution shape
├── metrics.ts                # MetricsCollector — wall ms, LLM calls, coord calls, tokens
├── trace.ts                  # aligned trace printer + injectable Clock / FakeClock
├── archetypes/
│   ├── hierarchical.ts       # supervisor classify → delegate → QA (§10.1 boss-worker)
│   ├── consensus.ts          # 3 generalists propose → vote → moderator on ties
│   ├── round-robin.ts        # deterministic LLM-free dispatch across a flat pool
│   └── blackboard.ts         # confidence-bid speaker selection, maxRounds hard stop
├── compare.ts                 # runs all four, renders the §10.5-style metrics table
└── index.ts                   # CLI entry point
tests/
├── metrics.test.ts
├── archetypes.test.ts
├── compare.test.ts
└── live/smoke.test.ts        # RUN_LIVE_TESTS=1 — hierarchical over T1, live
```

## Prerequisites

- **bun** ≥ 1.1 — `curl -fsSL https://bun.sh/install | bash`
- An **OpenRouter** API key for live runs — https://openrouter.ai/keys (offline runs need no key at all)

```bash
cp .env.example .env
$EDITOR .env    # set OPENROUTER_API_KEY (only needed for live)
```

## Quick start

No API key needed — deterministic `MockLlm`.

```bash
bun install
bun run dev                       # compare: runs all four, prints the metrics table
bun run src/index.ts hierarchical # one archetype with a readable step trace
bun run src/index.ts consensus
bun run src/index.ts roundrobin
bun run src/index.ts blackboard
```

### Run live

```bash
cp .env.example .env              # add OPENROUTER_API_KEY
export OPENROUTER_API_KEY=sk-or-...
bun run dev                       # same code, real model calls
```

Model tiers (all overridable): `OPENROUTER_MODEL=~google/gemini-flash-latest`,
`OPENROUTER_MODEL_SMALL=~anthropic/claude-haiku-latest`,
`OPENROUTER_MODEL_FRONTIER=~google/gemini-pro-latest`.
The defaults are OpenRouter's rolling aliases, which always point to the newest model of a family; the book prints `google/gemini-2.5-flash` and `google/gemini-2.5-pro`, which OpenRouter stopped serving in December 2026. Set the variable to pin a specific model. In a shell, quote an alias: it starts with `~`.

## Run with a local model (Ollama)

To run the archetypes against a free local model instead of OpenRouter, use Ollama's OpenAI-compatible endpoint. No account and no cost. The address must use https, or plain http to this machine only; any other address is refused, because the API key goes with every request.

```bash
ollama pull gemma3:4b
export OPENROUTER_BASE_URL=http://localhost:11434/v1
export OPENROUTER_API_KEY=ollama          # any non-empty value; Ollama ignores it
export OPENROUTER_MODEL=gemma3:4b OPENROUTER_MODEL_SMALL=gemma3:4b OPENROUTER_MODEL_FRONTIER=gemma3:4b
bun run dev
```

A small local model is slower and less reliable. In the live run of 19 December 2026 with `gemma3:4b`, all four archetypes resolved all four tickets, but the run took 427 s, and in the blackboard run the model bid the same specialist in every round, so the other specialists never claimed a ticket. See [`results/local-model-2026-12-19.md`](../../../results/local-model-2026-12-19.md). Live runs are never part of the test suite.

## Tests

```bash
bun run typecheck                 # tsc --noEmit, zero errors
bun test tests/                   # offline, deterministic, no key
bun run test:live                 # RUN_LIVE_TESTS=1 — hierarchical over T1, live
```

Tests are MockLlm-driven and use an injected `FakeClock`, so no assertion
depends on the wall clock. The live suite is gated by `RUN_LIVE_TESTS=1` and
skips cleanly otherwise.

## The metrics table

```
| Archetype    | wall ms | LLM calls | coord calls | tokens | tickets resolved |
```

| Column | Meaning |
| ------ | ------- |
| **wall ms** | End-to-end latency from an injected `Clock` (offline: `performance.now`). |
| **LLM calls** | Every underlying model call, including any retry-once reparses. |
| **coord calls** | **Coordination calls** — calls that do *not* themselves emit a final `draftReply`: classification, QA, votes/moderation, bids. The overhead of *organising* the team rather than *doing the work*. `LLM calls − coord calls` = resolution calls. |
| **tokens** | Prompt + completion tokens from real `usage` (offline: `ceil(chars/4)`). |
| **tickets resolved** | Distinct tickets with a final resolution. |

Reading a typical offline run: hierarchical spends 8 coordination calls (a
classify + a QA per ticket) — the supervisor bottleneck, visible; consensus
spends 3× the resolution calls (three proposals per ticket) — the price of
robustness; round-robin spends **zero** coordination calls — dispatch has no
LLM; blackboard's coordination scales with rounds × specialists — the bidding
chatter that makes swarms expensive to coordinate and hard to terminate.

## What this hands-on demonstrates

- **One agent primitive, four topologies** — every archetype is built from the
  same `makeAgent(role, systemPrompt, llm).ask()`; the *only* thing that
  differs between hierarchical, consensus, round-robin, and blackboard is the
  control flow wired around that primitive. See `src/agent.ts` +
  `src/archetypes/*.ts`.
- **The LLM seam as an offline/live switch** — `makeLlm()` picks `MockLlm` or
  `OpenRouterLlm` from one env var; every archetype's `run()` signature is
  identical either way. See `src/llm.ts`.
- **Coordination cost made measurable** — `MetricsCollector.record(usage,
  kind, calls)` tags every call `"coord"` or `"resolve"`, so the trade-offs
  §10.1 names in prose (bottleneck, 3× cost, zero coordination, bidding
  chatter) fall out of a table instead of being asserted. See `src/metrics.ts`.
- **Deterministic parallelism** — `MockLlm`'s synchronous queue shift means
  even `Promise.all` fan-out (consensus's 3 voters, round-robin's 3 workers)
  consumes canned responses in call order, so offline runs are exactly
  reproducible. See `src/llm.ts`.
- **JSON-in-text + zod at the boundary, with a typed retry** — not native
  tool-calling, so the mock stays a plain string queue; a failed parse feeds
  the schema error back to the model once before giving up. See
  `src/agent.ts`.

## Extending to the §10.5 protocol

`compare.ts` is a **single-trial substrate**. The full §10.5 comparison
protocol is: (1) repeat the trial N times and average — offline it's identical
every run, live it isn't; (2) add a **strictly-sequential** workload alongside
the parallelisable one, where hierarchical's serialisation stops being a
handicap and round-robin loses its edge; (3) add an **output-quality judge**
(an LLM-as-judge over `draftReply`) so "tickets resolved" becomes "tickets
resolved *well*" and consensus's accuracy on the contested T4 becomes
measurable, not asserted. Each archetype's `run(llm, tickets, metrics)`
signature is already the plug point.

## What is deliberately absent

The chapter is explicit about its scope. These belong in larger projects:

- **Multi-trial statistics** — `compare.ts` runs each archetype once; N-trial
  averaging (§10.5) is the first named extension, not built here.
- **A strictly-sequential workload** — all four tickets here are
  independently resolvable in any order; a workload with a real ordering
  dependency (where hierarchical's serialisation stops being a handicap) is
  out of scope.
- **An LLM-as-judge quality pass** — "tickets resolved" is a count, not a
  quality score; scoring `draftReply` against a rubric is named as a §10.5
  extension, not implemented.
- **Native tool-calling / function-calling APIs** — structured output is
  JSON-in-text + zod on purpose, to keep the offline mock a plain string
  queue; see Chapter 12 (MCP) for the tool-calling story.
- **A real ticketing-system integration** — `tickets.ts` is a fixed, four-row
  fixture, not a live queue/webhook consumer.

## Cross-chapter ties

| Chapter | Connection |
| ------- | ---------- |
| Ch 3 §3.2.3 "digital common sense" | `agent.ts`'s typed-error-fed-back retry-once is this pattern applied to schema validation. |
| Ch 4 Loop Pattern | Each archetype's per-ticket loop is a Plan-Act-Observe loop wired differently per topology. |
| Ch 10 §10.2.1 Contractor Paradigm | Hierarchical's supervisor/specialist split is the Contractor Paradigm made runnable. |
| Ch 11 / Ch 12 A2A / MCP | Out of scope here; these archetypes are the coordination patterns those protocols would carry between agents. |
| Ch 14 `observable-agent` | Same single-call-plus-validation primitive as `agent.ts`, with OTel spans, budget guardrails, and a Verifier Agent layered on. |

## Prior art & further reading

- **[`@langchain/langgraph-supervisor`](https://github.com/langchain-ai/langgraphjs) / [`-swarm`](https://github.com/langchain-ai/langgraphjs)** — prebuilt TS graphs for the hierarchical-supervisor and swarm archetypes (but only 2 of the 4).
- **[`openai/openai-agents-js`](https://github.com/openai/openai-agents-js)** — `examples/agent-patterns/` and `examples/handoffs/`; handoffs as a named primitive (works over OpenRouter via a custom `ModelProvider`).
- **AutoGen AgentChat** (`RoundRobinGroupChat`, `SelectorGroupChat`, `Swarm`) — Python, but the clearest conceptual taxonomy of team topologies and the reference this chapter's archetype names track.
- **Vercel AI SDK [workflow-patterns docs](https://ai-sdk.dev/docs/agents/workflows)** — the de-facto TS catalog of Anthropic's five workflow patterns.
- **OpenRouter [`@openrouter/agent`](https://github.com/OpenRouterTeam/typescript-agent)** — a very-on-theme, very-new lightweight agent SDK; cited as a sidebar, not a dependency.

As far as a GitHub survey (2026-07-17) shows, **no TS repo demonstrates all four
team archetypes side by side on one workload with a metrics table** — hierarchical
and swarm exist as LangGraph prebuilts, voting and blackboard only as micro-repos.
`archetype-arena` fills that gap.

## License

MIT © Andrei Besleaga
