# patterns-sampler

A minimal, **zero-framework** runnable sampler of the eight core agentic patterns from
Chapter 3 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*
(Andrei N. Besleaga, Wiley, First Edition). Each pattern is one small self-contained file that runs a
single fixed scenario end-to-end and prints a readable, numbered trace. Runs on **Bun** with
the `openai` SDK against **OpenRouter**; every demo and every offline test is
**deterministic with no API key** — a scripted `MockLlm` stands in for the model — and the
identical code switches to live models the moment `OPENROUTER_API_KEY` is set.

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the product view; diagrams in `docs/`.

![Screenshot](./docs/screenshot.png)

## Architecture

![Context](./docs/context.png)

![Components](./docs/components.png)

The only abstraction is one tiny **`Llm` seam** ([`src/llm.ts`](src/llm.ts)): a single
`complete(req)` interface with two implementations, `OpenRouterLlm` (real) and `MockLlm`
(a deterministic ordered script queue). That seam is what makes **offline determinism**
trivial — swap the model for a canned script, inject a `FakeClock`, and the same pattern
code becomes a reproducible test. Structured output is **JSON-in-text validated with zod
`safeParse` at the boundary** (`parseJson`), not native tool-calling: one less API surface,
and a parse failure returns a typed error string that is fed back to the model on the next
turn (digital common sense, §3.2.3). See [`docs/runtime.png`](./docs/runtime.png) for a
representative run (06 Evaluator-Optimizer) through this seam.

## Module layout

```
src/
├── llm.ts                       # the Llm seam: OpenRouterLlm, MockLlm, makeLlm(), parseJson()
├── trace.ts                     # numbered aligned trace printer + injectable Clock
├── index.ts                     # CLI entry: runs 01→08 in order, or one by number
└── patterns/
    ├── common.ts                # shared PatternResult / RunOpts types + runtime() helper
    ├── 01-five-step-loop.ts
    ├── 02-reflection.ts
    ├── 03-tool-use.ts
    ├── 04-planning-dag.ts
    ├── 05-supervisor-team.ts
    ├── 06-evaluator-optimizer.ts
    ├── 07-dynamic-routing.ts
    └── 08-handoff-swarm.ts
tests/
├── llm.test.ts                  # seam: MockLlm ordering + drain-raise, makeLlm() selection, JSON boundary
├── patterns.test.ts             # one load-bearing invariant per pattern
└── live/
    └── smoke.test.ts            # RUN_LIVE_TESTS=1 — one live call per pattern, shape assertions only
```

## Prerequisites

- **bun** ≥ 1.1 — `curl -fsSL https://bun.sh/install | bash`
- An **OpenRouter** API key — https://openrouter.ai/keys — only needed to run/test live; offline is the default and needs nothing.

```bash
cp .env.example .env
$EDITOR .env    # set OPENROUTER_API_KEY (optional, live only)
```

## Quick start

No API key required — everything is deterministic against the built-in `MockLlm`.

```bash
bun install
bun run dev                 # runs all 8 demos 01→08 in sequence
bun run src/index.ts 06     # run a single demo by number
```

Set `OPENROUTER_API_KEY` and `makeLlm()` transparently switches every demo to real models —
the demo code does not change. Model tiers are configurable (defaults shown):

```bash
export OPENROUTER_API_KEY=sk-or-...
export OPENROUTER_MODEL='~google/gemini-flash-latest'         # primary
export OPENROUTER_MODEL_SMALL='~anthropic/claude-haiku-latest' # cheap tier (router, evaluator)
export OPENROUTER_MODEL_FRONTIER='~google/gemini-pro-latest'  # "frontier" tier (hard routing)
bun run dev
```

See [`.env.example`](.env.example). Offline, these vars are ignored — `MockLlm` needs no model id.
The defaults are OpenRouter's rolling aliases, which always point to the newest model of a family; the book prints `google/gemini-2.5-flash` and `google/gemini-2.5-pro`, which OpenRouter stopped serving in December 2026. Set the variable to pin a specific model. In a shell, quote an alias: it starts with `~`.

## Run with a local model (Ollama)

To run the demos against a free local model instead of OpenRouter, use Ollama's OpenAI-compatible endpoint. No account and no cost. The address must use https, or plain http to this machine only; any other address is refused, because the API key goes with every request.

```bash
ollama pull gemma3:4b
export OPENROUTER_BASE_URL=http://localhost:11434/v1
export OPENROUTER_API_KEY=ollama          # any non-empty value; Ollama ignores it
export OPENROUTER_MODEL=gemma3:4b OPENROUTER_MODEL_SMALL=gemma3:4b OPENROUTER_MODEL_FRONTIER=gemma3:4b
bun run dev
```

A small local model is slower and less reliable. In the live run of 19 December 2026 with `gemma3:4b`, the full run took 282 s and stopped in the last demo: the model named a handoff target outside `sales`, `tech` and `billing`, and the schema check rejected it. Earlier demos also showed a repeated tool call, a replan with changed step ids, and a failed contract check. See [`results/local-model-2026-12-19.md`](../../../results/local-model-2026-12-19.md). Live runs are never part of the test suite.

## Tests

```bash
bun run typecheck   # tsc --noEmit, strict
bun test tests/     # offline, deterministic, no key needed
bun run test:live   # RUN_LIVE_TESTS=1 — one live call per pattern (needs a key)
```

Offline tests are `MockLlm`-driven with an injected `FakeClock`: no network, no wall-clock
assertions, zero flakiness. The live suite skips itself cleanly when `RUN_LIVE_TESTS` is unset.

## What this hands-on demonstrates

| # | Pattern | File | Scenario | § |
| - | ------- | ---- | -------- | - |
| 01 | Five-Step Loop | [`src/patterns/01-five-step-loop.ts`](src/patterns/01-five-step-loop.ts) | Robot vacuum cleans a 1-D corridor: scan → think → act → learn until clean | §3.2.1 |
| 02 | Reflection | [`src/patterns/02-reflection.ts`](src/patterns/02-reflection.ts) | Draft a TypeScript-ORM blurb; a critic scores it against a 3-point rubric; best-of-N fallback | §3.3.1 |
| 03 | Tool Use & ACI | [`src/patterns/03-tool-use.ts`](src/patterns/03-tool-use.ts) | "Seconds in 3.5 weeks?" — a deliberately invalid tool call's typed error is fed back, then the retry succeeds | §3.3.2 |
| 04 | Planning (plan-as-DAG) | [`src/patterns/04-planning-dag.ts`](src/patterns/04-planning-dag.ts) | Lisbon trip DAG; independent branch runs in parallel; a storm triggers exactly one replan | §3.3.3 |
| 05 | Multi-Agent (supervisor) | [`src/patterns/05-supervisor-team.ts`](src/patterns/05-supervisor-team.ts) | Supervisor delegates researcher → writer → editor to produce a 3-bullet MCP explainer | §3.3.4 |
| 06 | Evaluator-Optimizer | [`src/patterns/06-evaluator-optimizer.ts`](src/patterns/06-evaluator-optimizer.ts) | Tagline for "sparkling water for programmers"; generator vs evaluator on different model tiers; oscillation stop | §3.4.1 |
| 07 | Dynamic Routing | [`src/patterns/07-dynamic-routing.ts`](src/patterns/07-dynamic-routing.ts) | Cheap classifier routes 3 tasks to flash-lite / flash / pro; prints a latency + token table | §3.4.2 |
| 08 | Handoff / Swarm | [`src/patterns/08-handoff-swarm.ts`](src/patterns/08-handoff-swarm.ts) | sales → tech → billing with shared state, announced handoffs, and a ping-pong guard | §3.4.3 |

**Real-world uses for each pattern:**

- **01 Five-Step Loop** — incident-remediation bots, warehouse pickers, any autonomous job worker.
- **02 Reflection** — code-gen refined against compiler/test output, email-tone polishing, report QA.
- **03 Tool Use & ACI** — database lookups, API orchestration, retrieval-as-a-tool (the boundary MCP standardises in Ch 12).
- **04 Planning-as-DAG** — ETL pipelines, research fan-out, CI/CD agents; static vs dynamic replanning.
- **05 Supervisor team** — content teams, code-review chains, analysis pipelines (start vertical for debuggability).
- **06 Evaluator-Optimizer** — ad copy, legal-clause drafting, SQL optimization loops.
- **07 Dynamic Routing** — cost-tiered chatbots, support deflection, bulk document processing.
- **08 Handoff / Swarm** — omni-domain support desks, sales → onboarding → billing funnels (A2A in Ch 11 is the cross-org version).

## What is deliberately absent

Chapter 3 teaches the agent *loop* — the retry, the tool boundary, the handoff rule — and
a framework would hide exactly that. These belong in larger projects:

- **A framework or orchestration library** (LangGraph, an Agents SDK, etc.) — no-framework is the point.
- **Native tool-calling APIs** — structured output is JSON-in-text validated with zod at the boundary instead, keeping `MockLlm` a plain string queue.
- **Multi-turn conversation memory** beyond what each scenario scripts.
- **OTel instrumentation / budget guardrails** — Chapter 14's `observable-agent` is where this `Llm` seam grows spans, hard token/iteration/wall-clock caps, and a circuit breaker.
- **The MCP tool-calling boundary and A2A cross-org protocol** — Chapters 12 and 11 standardise what patterns 03 and 08 preview in miniature.

## Cross-chapter ties

| Chapter | Connection |
| ------- | ---------- |
| Ch 4 §4.4 Loop Pattern | Five-Step Loop (01) is the canonical Plan-Act-Observe loop shown at its smallest. |
| Ch 7 §7.8 Validation Reasoning Loop | Tool Use & ACI's (03) typed-error retry is the same gating idea applied to a single tool call. |
| Ch 11 A2A | Handoff / Swarm (08) is the single-process analogue of the cross-org A2A protocol. |
| Ch 12 MCP | Tool Use & ACI (03) previews the tool-calling boundary MCP later standardises. |
| Ch 14 `observable-agent` | Its Verifier Agent is the production form of Reflection (02) / Evaluator-Optimizer (06); its `Llm` seam is this project's seam plus full OTel instrumentation and hard budget guardrails. |

## Prior art & further reading

- **Vercel AI SDK — workflow patterns**: <https://ai-sdk.dev/docs/agents/workflows> — the de-facto TypeScript catalog of Anthropic's five workflow patterns.
- **`openai/openai-agents-js`**: [`examples/agent-patterns/`](https://github.com/openai/openai-agents-js/tree/main/examples/agent-patterns) and [`examples/handoffs/`](https://github.com/openai/openai-agents-js/tree/main/examples/handoffs) — the closest maintained TS pattern catalog; handoffs as a named primitive.
- **LangGraph.js prebuilts**: [`@langchain/langgraph-supervisor`](https://github.com/langchain-ai/langgraphjs) and `@langchain/langgraph-swarm` — supervisor and swarm as reusable graphs.
- **AutoGen AgentChat** — its team taxonomy (RoundRobinGroupChat / SelectorGroupChat / Swarm) remains the best conceptual reference for multi-agent coordination (Python).
- **OpenRouter `@openrouter/agent`**: [OpenRouterTeam/typescript-agent](https://github.com/OpenRouterTeam/typescript-agent) — a very light, on-theme agent SDK (early days; cited as a sidebar).

These are pointers, not dependencies: this project deliberately depends only on `openai` and `zod`.

## License

MIT — see [LICENSE](../../../LICENSE).
