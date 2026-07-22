# Research Loop — Product Design

> Companion document for **Chapter 4 §4.8** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

## 1. Summary

A minimal autonomous ReAct loop — Think → Act → Observe — built on the Anthropic Messages API with file-based checkpointing. Demonstrates the **agentic shift** itself: a fixed classical pipeline replaced by a model-driven loop that decides when to call tools, when to stop, and how to recover after a crash. About 200 lines of TypeScript across `loop.ts` (~120), `tools.ts`, `checkpoint.ts`.

## 2. PRD — Product Requirements

- **Audience.** A developer who has used the Anthropic SDK for single-turn calls and wants the smallest honest example of a multi-step research loop.
- **Problem.** A single-shot `messages.create()` call cannot iterate: it cannot search, observe, and continue. Classical scripts can't reason about when to stop.
- **Goals.** (a) a strict ReAct loop with an iteration ceiling; (b) one Zod-typed tool (`web_search`); (c) durable checkpoint after every super-step; (d) deterministic re-entry if interrupted; (e) returns a final text answer.
- **Non-goals.** Multiple tools; multi-agent teams; vector retrieval; production observability — all deferred to later chapters.
- **Acceptance criteria.** (a) loop bounded by `MAX_ITER = 6`; (b) checkpoint round-trip (write → kill → resume) returns the cached answer when the assistant turn was already terminal; (c) tool input is Zod-validated at the ACI boundary; (d) returns best-effort text on iteration ceiling instead of crashing.

## 3. SPEC — Functional & Non-Functional

**Functional**

- `runLoop(threadId, userGoal)` → `Promise<string>` — the entry point.
- Checkpoint format: `{ threadId, messages: MessageParam[], iter: number }`, JSON-serialised to `./checkpoints/<threadId>.json`.
- Tool definition: `WEB_SEARCH_TOOL` with `WebSearchInput = z.object({ query: z.string().min(3) })`.
- `_setClient(c)` test hook injects a mock client.

**Non-functional**

- Strict TypeScript (`strict: true`, `NodeNext` resolution); namespace-style `Anthropic.Messages.*` type access.
- No network at test time — `vitest run` uses an injected mock; integration tests run only with `ANTHROPIC_API_KEY` set.
- Deterministic re-entry: replaying the same checkpoint produces the same return value if the assistant turn was terminal.

**Out-of-scope**

- Multiple concurrent loops; distributed checkpointing; LLM-graded answer evaluation.

## 4. User Stories

1. *As a developer, I want a one-function ReAct loop so that I can read the agentic shift end-to-end in 80 lines.*
   - Given a `userGoal` and a fresh `threadId`, when `runLoop(threadId, goal)` runs, it iterates ≤ 6 times, calls `webSearch` zero or more times, and returns a text answer.

2. *As a developer, I want durable checkpointing so that a crashed run resumes without losing progress.*
   - Given a checkpoint with `iter=2` and a terminal assistant turn, when `runLoop()` is re-invoked with the same `threadId`, it returns the cached text immediately without calling the model.

3. *As a developer, I want tool inputs validated at the ACI boundary so that malformed model output doesn't reach my code.*
   - Given an LLM tool_use block with `input = { query: "" }`, when execution reaches `WebSearchInput.parse(input)`, Zod throws before `webSearch` is called.

4. *As a developer, I want an iteration ceiling so that runaway loops can't burn unbounded tokens.*
   - Given the loop runs `MAX_ITER` times without a terminal turn, when control falls through, the loop sends one final "best-effort" prompt and returns its text.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — Think / Act / Observe.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| ReAct loop (§4.4) | `runLoop()` in `src/loop.ts` |
| Tool / ACI boundary (§3.3.2) | `WEB_SEARCH_TOOL` + `WebSearchInput.parse()` |
| State Checkpointing (§4.6) | `loadCheckpoint` / `saveCheckpoint` in `src/checkpoint.ts` |
| Iteration ceiling | `MAX_ITER = 6` + best-effort branch |
| Test-time injectability | `_setClient()` |

## 7. Summary

This project is intentionally the **smallest honest agent loop** in the book. Everything bigger — multi-agent teams (Ch8/9), verifier agents (Ch14), validation gates (Ch7), governance proxies (Ch15) — composes around exactly this shape: a model loop with typed tools and a durable checkpoint. Ch7's `validation-reasoning-loop` is the immediate next step, wrapping each turn with a System-2 validator + reflection-augmented buffer write.

## 8. References

- Manuscript: Ch4 §4.4 (Loop Pattern), §4.5 (Evaluator-Optimizer), §4.6 (State Checkpointing), §4.8 (this hands-on listing).
- Code: `src/loop.ts`, `src/checkpoint.ts`, `src/tools.ts`, `src/index.ts`; tests under `tests/`.
- Cross-chapter: Ch6 §6.4 (failure-as-catalyst memory), Ch7 §7.11 (validated wrapper), Ch14 §14.9 (observability + budget).
