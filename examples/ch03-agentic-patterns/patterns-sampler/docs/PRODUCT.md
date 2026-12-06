# patterns-sampler — Product Design

> Companion document for **Chapter 3 §3.2–§3.4** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*. The project's `README.md` already carries the pattern → file → scenario table and the run/test instructions; this PRODUCT.md is the unified product view.

## 1. Summary

A minimal, zero-framework runnable sampler of the eight core agentic patterns from Chapter 3: Five-Step Loop, Reflection, Tool Use & ACI, Planning-as-DAG, Supervisor team, Evaluator-Optimizer, Dynamic Routing, and Handoff/Swarm. Each pattern is one small self-contained file that runs a fixed scenario end-to-end and prints a readable, numbered trace. The only shared abstraction is a one-method `Llm` seam (`complete(req)`) with two implementations — a scripted, deterministic `MockLlm` for offline runs and tests, and `OpenRouterLlm` for live calls against three OpenRouter model tiers. Runs on **Bun** with the `openai` SDK.

## 2. PRD — see README.md

The PRD lives in [`../README.md`](../README.md): the pattern → file → scenario table, real-world use cases per pattern, offline/live run instructions, and design notes. Summary:

- **Audience.** A reader of Chapter 3 wanting to see each pattern run, and a developer wanting a copy-pasteable skeleton for each control-flow shape.
- **Goals.** One runnable, readable demo per pattern; identical demo code for offline (`MockLlm`) and live (`OpenRouterLlm`) execution; a numbered trace that makes each pattern's control flow legible without a debugger.
- **Non-goals.** A framework or orchestration library (the chapter's point is that these patterns are plain control flow); native tool-calling (structured output is JSON-in-text validated with zod instead, keeping the mock a plain string queue); production error handling beyond the typed retry-on-parse-failure boundary.
- **Acceptance criteria.** (a) all 8 demos run to completion offline with `bun run dev`, no API key; (b) `makeLlm()` transparently switches every demo to live models when `OPENROUTER_API_KEY` is set, with no demo-code changes; (c) offline tests are fully deterministic (`MockLlm` + injectable `Clock`, no network, no wall-clock assertions); (d) a bad model response never throws — it becomes a typed error string fed back to the model on retry.

## 3. SPEC — Functional & Non-Functional

**Functional**

- `src/llm.ts` — the `Llm` seam: `LlmRequest`/`LlmResponse` types, `OpenRouterLlm` (real, via the `openai` SDK against OpenRouter), `MockLlm` (ordered script queue), `makeLlm(script)` (env-driven selection), and `parseJson()` (zod `safeParse` JSON-in-text boundary).
- `src/trace.ts` — the numbered, aligned trace printer plus an injectable `Clock` so no pattern or test depends on wall-clock time.
- `src/patterns/*.ts` — eight pattern modules (`01-five-step-loop.ts` … `08-handoff-swarm.ts`), each exporting `run(llm, opts) -> PatternResult` and its own mock `script`.
- `src/index.ts` — CLI entry point: runs all 8 demos in order, or one by number (`bun run src/index.ts 06`).

**Non-functional**

- Strict TypeScript (`tsc --noEmit`); Bun runtime; tests via `bun test`.
- Zero framework dependency — the only runtime dependencies are `openai` (the SDK, pointed at OpenRouter) and `zod` (the structured-output boundary).
- Offline determinism is a hard requirement: `MockLlm` is a plain ordered queue (no randomness), token usage is estimated as `ceil(chars/4)` (no clock), and `FakeClock` replaces wall-clock time in tests.

**Out-of-scope**

- Native tool-calling APIs, multi-turn conversation memory beyond what each scenario scripts, and any orchestration framework (LangGraph, Agents SDK, etc.).

## 4. User Stories

1. *As a reader of Chapter 3, I want to run each pattern and see its trace so that the abstract pattern description becomes a concrete, inspectable control flow.*
   - Given `bun run dev`, when the process runs, then all 8 demos execute in order and each prints a numbered, aligned trace ending in a one-line summary.

2. *As a developer evaluating Evaluator-Optimizer, I want to see the generator and evaluator disagree and converge so that I understand the oscillation guard and best-draft fallback.*
   - Given `bun run src/index.ts 06`, when the mock script runs scores 60 → 78 → 90, then the pattern accepts the round-3 draft once its score crosses `THRESHOLD = 85` and reports the round and score.

3. *As a developer with an OpenRouter key, I want the identical demo code to run against real models so that I can validate pattern behavior beyond the scripted mock.*
   - Given `OPENROUTER_API_KEY` is exported, when any demo runs, then `makeLlm()` returns `OpenRouterLlm` instead of `MockLlm` with no changes to any pattern file, and the console reports `[live]` instead of `[offline]`.

4. *As a test author, I want offline tests to be deterministic so that CI never flakes on network or timing.*
   - Given `bun test tests/`, when the suite runs, then every assertion is driven by `MockLlm`'s ordered script and an injected `FakeClock` — no network call, no wall-clock read, in any of `llm.test.ts` or `patterns.test.ts`.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — representative pattern run (06 Evaluator-Optimizer).**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| Five-Step Loop (§3.2.1) | `src/patterns/01-five-step-loop.ts` — scan → think → act → learn corridor-cleaning loop |
| Reflection (§3.3.1) | `src/patterns/02-reflection.ts` — generator + critic rubric loop, best-of-N fallback |
| Tool Use & ACI (§3.3.2) | `src/patterns/03-tool-use.ts` — invalid tool call → typed error → retry |
| Planning / plan-as-DAG (§3.3.3) | `src/patterns/04-planning-dag.ts` — ready-set scheduling, parallel branch, storm-triggered replan |
| Multi-Agent supervisor (§3.3.4) | `src/patterns/05-supervisor-team.ts` — researcher → writer → editor delegation |
| Evaluator-Optimizer (§3.4.1) | `src/patterns/06-evaluator-optimizer.ts` — separate generator/evaluator tiers, threshold + oscillation guard |
| Dynamic Routing (§3.4.2) | `src/patterns/07-dynamic-routing.ts` — cheap classifier routes to small/mid/frontier tiers |
| Handoff / Swarm (§3.4.3) | `src/patterns/08-handoff-swarm.ts` — sales → tech → billing chain, ping-pong guard |
| The Llm seam (§3.1 design note) | `src/llm.ts` — `Llm`, `OpenRouterLlm`, `MockLlm`, `makeLlm()`, `parseJson()` |
| Trace + Clock | `src/trace.ts` |
| CLI entry point | `src/index.ts` |
| Acceptance harness | `tests/llm.test.ts` (seam), `tests/patterns.test.ts` (per-pattern invariant), `tests/live/smoke.test.ts` (opt-in live) |

## 7. Summary

This project is the runnable companion to Chapter 3's pattern catalog — eight files, eight patterns, one shared seam. It deliberately stays framework-free so the control flow each pattern teaches (the retry, the tool boundary, the handoff rule) stays visible in the source rather than hidden inside a library. The Python and PHP ports under `agentic-ai-python` and `agentic-ai-php` implement the identical eight scenarios over the same `Llm` seam shape, with only language-idiomatic differences documented in each port's README (structured-output validator, concurrency model).

## 8. References

- Book: Ch3 §3.2 (Five-Step Loop), §3.3 (Reflection, Tool Use & ACI, Planning, Multi-Agent), §3.4 (Evaluator-Optimizer, Dynamic Routing, Handoff/Swarm).
- Code: `src/{llm,trace,index}.ts`; `src/patterns/{01..08}-*.ts`; `tests/`.
- External: `openai` SDK, `zod`, OpenRouter gateway (rolling aliases `~google/gemini-flash-latest`, `~anthropic/claude-haiku-latest`, `~google/gemini-pro-latest`).
- Cross-chapter: Ch11 (A2A is the cross-org version of Handoff/Swarm), Ch12 (MCP standardises the ACI boundary Tool Use previews), Ch14 (`observable-agent` upgrades this seam's `Llm` interface to a fully instrumented, budget-guarded loop).
