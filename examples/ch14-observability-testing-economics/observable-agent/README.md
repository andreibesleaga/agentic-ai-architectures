# observable-agent

Chapter 14 §14.9 — the simplest observable autonomous agent. ReAct loop, OTel traces, three hard guardrails, a circuit breaker that degrades the model at 75 % budget, and a Verifier Agent gating the final output. Runs on **bun** against **OpenRouter**.

~370 lines of source across six modules + ~370 lines of tests across six files. The manuscript prints the PRD, spec, architecture, and a ~130-line TypeScript skeleton at §14.9.1–14.9.4 — this project is the runnable port, kept faithful on purpose (the extra LOC vs. the manuscript skeleton is types, comments, dependency injection for testability, and error handling at the boundaries).

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **observable-agent**.

![Screenshot](./docs/screenshot.png)

---

---

## PRD (§14.9.1)

| Field          | Specification                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Goal**       | Run an autonomous task in a ReAct-style loop with full OTel telemetry, hard token / iteration / wall-clock guardrails, a Verifier Agent that gates the final output, and a circuit breaker that degrades to a smaller model when 75 % of the budget is consumed.                                                                                                                                                          |
| **Users**      | A single developer running the agent locally; production target is a Node 22 / Bun service with OTel exporting to any compliant backend (Langfuse, Helicone, Phoenix, Datadog).                                                                                                                                                                                                                                           |
| **Inputs**     | A user goal in natural language; a tool catalog (not exercised in this minimal example — the manuscript explicitly defers tool dispatch).                                                                                                                                                                                                                                                                                 |
| **Outputs**    | A typed `Result` (`{ ok: true, output, iterations, totalTokens }` or `{ ok: false, reason, iterations, totalTokens }`) plus an OTel trace tree on stdout (or to your configured OTLP endpoint).                                                                                                                                                                                                                           |
| **Non-goals**  | AP2 / x402 / AgentKit integration; multi-agent orchestration; durable suspension. Those build on this chassis but are out of scope for the simplest example.                                                                                                                                                                                                                                                              |
| **Acceptance** | (a) Every step emits an OTel span with GenAI semantic-convention attributes. (b) `MAX_TOKENS`, `MAX_ITERATIONS`, and `MAX_WALL_CLOCK_MS` are enforced as hard runtime guards. (c) On 75 % budget consumption the loop degrades to a smaller model. (d) The Verifier Agent gates the final answer; rejection returns `{ ok: false, reason: "verifier-rejected: …" }`. (e) The instrumentation pins to OTel (SemConv v1.36.0+) with the `gen_ai_latest_experimental` opt-in and is regression-tested against the current spec. |

> **Fidelity note.** The table above reproduces the manuscript's PRD; the
> *Users*, *Inputs*, and *Outputs* rows are lightly reworded for this Bun /
> OpenRouter port, and criterion (d)'s rejection reason carries the verifier's
> explanation here (`"verifier-rejected: …"`). It is therefore close to, but not
> strictly, verbatim.
>
> **Criterion (e) is not implemented here.** It is the one acceptance criterion
> this sampler does not meet. `src/agent.ts` and `src/verifier.ts` set GenAI-style
> span attributes by hand (`gen_ai.system`, `gen_ai.operation.name`,
> `gen_ai.request.model`, `gen_ai.usage.input_tokens` /
> `gen_ai.usage.output_tokens`), but the project does **not** take a direct,
> version-pinned dependency on `@opentelemetry/semantic-conventions`, does **not**
> set the `gen_ai_latest_experimental` opt-in
> (`OTEL_SEMCONV_STABILITY_OPT_IN=gen_ai_latest_experimental`), and has **no test**
> that regression-checks the emitted attribute names against the current SemConv
> release. That is deliberate scope for a teaching example: the skeleton shows the
> shape of GenAI telemetry, while pinning the convention version and regression-
> testing against it is production hygiene left to the reader.


---

## Architecture

```
                    ┌───────────────────────┐
   user goal ──────▶│  agent.execute (root) │
                    │   span: gen_ai.system │
                    └──────────┬────────────┘
                               │
                  ┌────────────▼────────────┐
                  │  while iter < MAX_ITER  │
                  │                         │
                  │  ┌── budget meter ──┐   │  hard guards
                  │  │ tokens / time    │   │  → terminate(span, reason)
                  │  └──────────────────┘   │
                  │                         │
                  │  ┌── circuit breaker ┐  │  totalTokens / MAX_TOKENS
                  │  │ degrade @ 75 %    │  │  ≥ 0.75 → swap to SMALL
                  │  └───────────────────┘  │
                  │                         │
                  │  agent.plan (span)      │  per-iter LLM call
                  │   ├─ OpenAI SDK         │  primary / small model
                  │   └─ OpenRouter         │
                  │                         │
                  │  text.includes("FINAL:")│
                  │       ├─ yes ──┐        │
                  │       └─ no    │        │
                  └────────────────┼────────┘
                                   │
                       ┌───────────▼──────────┐
                       │  verifier.check span │   different SDK
                       │  Anthropic SDK       │   different model family
                       │  openai/gpt-4o-mini  │   (Byzantine consensus §14.6.2)
                       └───────────┬──────────┘
                                   │
                       ┌───────────▼──────────┐
                       │ Result               │  typed, Zod-validated
                       └──────────────────────┘
```

Telemetry is exported span by span (`src/instrument.ts` initialises Traceloop with `disableBatch: true`) — by default the spans land on stdout via `ConsoleSpanExporter`. Set `OTEL_EXPORTER_OTLP_ENDPOINT` to redirect to any OTLP/HTTP receiver.

---

## Module layout

```
src/
├── instrument.ts   # OTel + Traceloop init (loaded FIRST by index.ts)
├── config.ts       # MAX_TOKENS / MAX_ITERATIONS / MAX_WALL_CLOCK_MS / DEGRADE_AT / model ids
├── result.ts       # Zod ResultSchema + Result type
├── verifier.ts     # verify(goal, candidate) — Anthropic SDK + openai/gpt-4o-mini
├── agent.ts        # runAgent(goal) — ReAct loop + budget meter + circuit breaker
└── index.ts        # CLI entry point
tests/
├── fakes.ts                  # in-test fakes for the OpenAI + Anthropic clients
├── budget.test.ts            # MAX_TOKENS, MAX_ITERATIONS, MAX_WALL_CLOCK_MS hard guards
├── circuit-breaker.test.ts   # degrade-at-75 % behaviour
├── verifier.test.ts          # PASS / REJECT parsing
├── agent.test.ts             # full loop: happy path + verifier reject + multi-iter
└── live/live.test.ts         # opt-in real OpenRouter smoke
```

---

## Prerequisites

- **bun** ≥ 1.1 — `curl -fsSL https://bun.sh/install | bash`
- An **OpenRouter** API key — https://openrouter.ai/keys (the default model trio is on the free / cheap tier)

```bash
cp .env.example .env
$EDITOR .env    # set OPENROUTER_API_KEY
```

## Quick start

```bash
bun install

# Default goal: "What is 2 + 2? Reply with one short sentence ending in FINAL: <answer>."
bun run src/index.ts

# Custom goal
bun run src/index.ts "List three prime numbers under 20. End with FINAL: <list>."

# Watch the trace tree alongside the result
OTEL_EXPORTER_OTLP_ENDPOINT=                       \
  bun run src/index.ts "Define ReAct. End with FINAL: <one-sentence>."
```

The console exporter prints every span as a JSON blob on stdout. The `Result` JSON is printed last under `--- result ---`.

## Tests

```bash
# Unit tests — fully offline, no network, no API key needed.
bun run test

# Live smoke — exercises real OpenRouter (3 API calls: 1 plan + 1 plan + 1 verify).
# Auto-skips when OPENROUTER_API_KEY is unset.
OPENROUTER_API_KEY=sk-or-... bun run test:live
```

Default `bun run test` only runs `tests/{budget,circuit-breaker,verifier,agent}.test.ts`. The `live.test.ts` file is invoked explicitly by `test:live`.

## Observability — wire it to a real backend

Set `OTEL_EXPORTER_OTLP_ENDPOINT` to any OTLP/HTTP receiver:

| Backend                                                  | Endpoint                                                             |
| -------------------------------------------------------- | -------------------------------------------------------------------- |
| **Local Jaeger** (`docker run jaegertracing/all-in-one`) | `http://localhost:4318/v1/traces`                                    |
| **Phoenix** (open-source, Arize)                         | `http://localhost:6006/v1/traces`                                    |
| **Langfuse** (self-hosted)                               | `https://<your-langfuse>/api/public/otel/v1/traces`                  |
| **Helicone**                                             | `https://api.worker.helicone.ai/oai/v1/otel/v1/traces` (set headers) |
| **Datadog** (`dd-trace-agent`)                           | `http://localhost:4318/v1/traces`                                    |

See §14.3 of the manuscript for a survey of these platforms.

## What this hands-on demonstrates

Every primitive §14.9 names is in this skeleton, mapped to the file you can read in ≤ 5 minutes:

- **OTel-compliant tracing + the L0 / L1 span hierarchy** — `agent.execute` (root) + `agent.plan` (per iteration) + `verifier.check`. See `src/agent.ts`, `src/verifier.ts`.
- **GenAI semantic-convention attributes** — `gen_ai.system`, `gen_ai.operation.name`, `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`. See `src/agent.ts`.
- **Hard guardrails** — `MAX_TOKENS`, `MAX_ITERATIONS`, `MAX_WALL_CLOCK_MS` enforced inside the loop, non-overridable. See `src/config.ts` + `src/agent.ts`.
- **Circuit breaker** — model degrades from `PRIMARY` to `SMALL` at `DEGRADE_AT = 0.75`. Emits a `circuit-breaker.degrade` span event. See `src/agent.ts`.
- **Verifier Agent (§14.6)** — different SDK (`@anthropic-ai/sdk`) calling a different model family (`openai/gpt-4o-mini`) on purpose, against the same OpenRouter gateway. See `src/verifier.ts`.
- **Privacy default (§14.2.3)** — `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT=false` is set unless the user opts in. See `src/instrument.ts`.
- **LLM gateway pattern (§10.3.2)** — every model call goes through `https://openrouter.ai/api/v1`; swap to LiteLLM or direct providers by editing two env vars.

## What is deliberately absent

The chapter is explicit about its scope. These belong in larger projects:

- **AP2 / x402 / AgentKit (§14.8)** — no agentic-wallet integration. Lives in production builds.
- **Durable execution / Restate (§14.7)** — one library swap; out of scope here.
- **Full RAG / L4 retrieval span (§14.2.1)** — one extra `tracer.startActiveSpan("retrieval", ...)` on the embedding step.
- **Compliance-proxy enforcement (Chapter 15)** — the policy-as-code layer that short-circuits forbidden tool calls before the model sees them.

## Cross-chapter ties

| Chapter                                             | Connection                                                                                                     |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Ch 3 §3.3.1 Reflection / §3.4.1 Evaluator-Optimizer | The Verifier Agent in `src/verifier.ts` is the production form of the Evaluator-Optimizer pattern.             |
| Ch 4 §4.4 Loop Pattern                              | `runAgent` is the canonical Plan-Act-Observe loop with a budget meter wrapped around it.                       |
| Ch 6 §6.6 Conscience Layer                          | The Verifier sits where a Conscience Layer would re-inject constraints — but it gates instead of re-injecting. |
| Ch 7 §7.8 Validation Reasoning Loop                 | Same gating idea, applied to the agent's _output_ rather than to its _reasoning_.                              |
| Ch 10 §10.3 Hybrid SLM routing                      | The 75 % degrade-to-SMALL is the baby cousin of full hybrid SLM routing.                                       |
| Ch 11 / Ch 12 A2A / MCP                             | Out of scope here; this is the substrate they would wrap.                                                      |
| Ch 15 Compliance-proxy                              | The proxy would sit _outside_ this agent, enforcing policy-as-code on its outbound LLM calls.                  |
| Ch 17 §17.5 EcoTechnoPolitics                       | The token budget + circuit breaker are the material-accountability hooks for §17.5.2.                          |

## License

MIT — see the [repository LICENSE](../../LICENSE).
