# Validation Reasoning Loop (Bun)

Ch 7 §7.11 hands-on. The loop runs the §7.8 flow: **propose → validate → score → execute → reflect**. The validator (§7.6.2 Soft Symbolic Control) gates every plan before any tool fires. Rejections force the proposer to try again, up to a fixed cap. Failures land in the Ch 6 Experience Buffer with a verbalised reflection attached. Runs on Bun, ~200 lines of TypeScript.

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **validation-reasoning-loop**.

![Screenshot](./docs/screenshot.png)

---

## Run

```bash
bun install
cp .env.example .env       # OPENROUTER_API_KEY optional

bun run dev                # demo with the scripted proposer (no API key needed)
bun run test               # strict typecheck + all (a)–(d) acceptance criteria
```

With `OPENROUTER_API_KEY` set the proposer calls a real LLM (`~anthropic/claude-haiku-latest` by default, OpenRouter's rolling alias for the newest Claude Haiku) and falls back to the scripted version on any error (no key, a provider error such as a retired model ID, an unparseable reply, a network failure); one scripted proposer lives for the whole run, so the fallback still converges in 3 iterations. The scripted proposer is what makes the tests deterministic offline — it cycles through three plans: invalid → low-score → valid.

Expected demo output (scripted):

```
Loop iterations: 3
Plan accepted (3 steps):
  1. search({"query":"topic"}) — evidence: seed-source
  2. validate-evidence({"ids":["doc-A"]}) — evidence: doc-A
  3. draft({"topic":"topic"}) — evidence: doc-A
```

Iterations = 3 because the loop rejects the first plan (schema-invalid — one step cites no evidence), rejects the second (meta-cognitive-score-too-low — `validate-evidence` is required and missing), and accepts the third.

## What it teaches

The five §7.11 primitives the snippet exposes:

| Primitive | Where to find it |
| --------- | ---------------- |
| **System-1 hypothesis generation** | `src/propose.ts` — `makeLlmProposer` / `makeScriptedProposer` |
| **System-2 constraint validation** (Soft Symbolic Control, §7.6.2) | `src/loop.ts` → `validate()` |
| **Meta-cognitive scoring** (§7.8 step 4) | `src/loop.ts` → `score()` |
| **Async execution with per-step error capture** | `src/loop.ts` → the `for…catch` block in `runReasoningLoop` |
| **Reflection persistence** (§6.4) | `ctx.buffer.add(...)` — writes into the Ch 6 Experience Buffer |

## Acceptance criteria (Table 7-4)

| # | Criterion | How it's verified |
| - | --------- | ----------------- |
| (a) | Every plan passes the validator before any tool fires | `(a)` test: only the accepted plan's tools appear in the dispatch trace |
| (b) | Failed validation re-proposes up to a deterministic cap | `(b)` test: scripted proposer converges in 3 iterations; `maxIter=2` forces failure |
| (c) | Every executed step records evidence citations | `(c)` test: `step.evidence.length >= 1` on every executed step |
| (d) | Rejections + reflections persist into the Ch 6 buffer | `(d)` test: step failure and iteration-ceiling failure both produce reflections |

## Composition with Ch 6

The loop's `ctx.buffer` is a local standalone implementation of the Ch 6 `ExperienceBuffer` — when a step fails, the reflection lands in a local SumTree-backed JSON file. **This is the chapter's central pedagogical move:** the reasoning loop = Ch 4 Loop pattern + Ch 4 Evaluator-Optimizer + Ch 6 Experience Buffer, composed.

## Differences from the book's snippet (§7.11.4)

- `ctx.buffer` is typed as the real `ExperienceBuffer` (the book uses an `any` adapter); the test (d) verifies persistence through the local Ch 6 module.
- The proposer is split out into `src/propose.ts` with both an LLM-backed implementation and a scripted fallback — the book leaves `propose` abstract.
- A small mock toolset (`src/tools.ts`) is added so the loop can actually execute steps in the demo and tests; the book treats `dispatch` as abstract.
