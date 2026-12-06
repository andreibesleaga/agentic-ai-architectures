# Observable Agent — Product Design

> Companion document for **Chapter 14 §14.9** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*. The project's `README.md` already carries the book's PRD (with a note on the one acceptance criterion this sampler does not implement); this PRODUCT.md is the unified product view.

## 1. Summary

The simplest observable autonomous agent: a ReAct-shaped loop with full OTel telemetry, three **hard guardrails** (token / iteration / wall-clock), a **circuit breaker** that degrades to a smaller model at 75% budget, and a **Verifier Agent** (different family on purpose) that gates the final output. ~370 lines of source + ~370 lines of tests across six files. Runs on Bun against OpenRouter; with OTel exporters swappable to Langfuse / Helicone / Phoenix / Datadog without code changes.

## 2. PRD — see README.md

The PRD lives in [`../README.md`](../README.md) (from the book's §14.9.1, with a fidelity note). Summary:

- **Audience.** Single developer locally; production target is Node 22 / Bun + any OTel-compliant backend.
- **Goals.** Hard budget caps; OTel coverage; circuit breaker; Verifier Agent for final-output gating.
- **Non-goals.** Tool dispatch (deferred to the rest of the chapter); production exporter selection (env-driven).
- **Acceptance criteria.** (a) every state transition emits an OTel span; (b) 75% budget triggers model degradation; (c) Verifier Agent rejects produce an in-band failure, never a thrown error; (d) tests pass without API keys via injected fakes.

## 3. SPEC — Functional & Non-Functional

**Functional**

- `agent.ts` — main ReAct loop with span emission per transition.
- `verifier.ts` — different-family verifier using Anthropic SDK against the OpenRouter gateway to call a GPT Mini model (`~openai/gpt-mini-latest` by default).
- `instrument.ts` — Traceloop init + ConsoleSpanExporter (default) or OTLPTraceExporter (when `OTEL_EXPORTER_OTLP_ENDPOINT` is set).
- `config.ts` — externalised constants (model IDs, gateway URLs, budget defaults).
- `result.ts` — Zod `ResultSchema`: `{ ok, output?, reason?, iterations, totalTokens }` (`output` on success, `reason` on failure).

**Non-functional**

- Strict TS; Bun runtime; tests via `bun test`.
- OTel privacy default: prompt/response capture *off* unless `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT` flips it.
- Zod (3.25.76) for input schemas.

**Out-of-scope**

- Tool dispatch (deferred to higher-level examples).

## 4. User Stories

1. *As an SRE, I want every model call traced so that I can debug latency without instrumenting each chapter individually.*
   - Given Traceloop init runs first, when any SDK call fires, an OTel span captures it.

2. *As a finance lead, I want runaway loops bounded so that I never get a surprise bill.*
   - Given a hard budget (tokens / iter / wall-clock), when any cap is hit, the loop returns `{ ok:false, reason:"budget_exceeded" }`.

3. *As a quality engineer, I want a Verifier Agent of a different family so that single-model failure modes don't pass review.*
   - Given the primary loop uses a Gemini Flash model, when the verifier runs on the candidate, it uses a GPT Mini model via OpenRouter to grade PASS/REJECT.

4. *As an operator, I want graceful model degradation at 75% budget so that a near-full budget still produces *some* answer.*
   - Given budget usage crosses 75%, when the next iteration starts, the model swaps to a smaller (cheaper) variant and the agent continues.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — ReAct + spans + budget + verifier.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| OTel + GenAI semantic-conventions (§14.3) | `src/instrument.ts` (Traceloop + OTLP/Console exporter) |
| Hard guardrails (§14.4) | `src/agent.ts` token + iter + wall-clock counters |
| Circuit breaker (§14.4.2) | model-degrade branch at 75% budget |
| Verifier Agent (§14.6) | `src/verifier.ts` different family via OpenRouter |
| Acceptance harness (§14.9) | `tests/{budget,circuit-breaker,verifier,agent}.test.ts` |

## 7. Summary

This project is the **runnable port** of §14.9.1-§14.9.4 — kept faithful on purpose. Extra LOC over the book's skeleton is types, comments, DI for testability, and boundary error handling. It is the smallest honest answer to "how do I instrument and gate an agent". Ch15's `compliance-proxy` does this at the *network* layer (sidecar policy); Ch13's `agent-home` ships the stderr-shaped span path that this project upgrades to a real exporter.

## 8. References

- Book: Ch14 §14.3 (OTel), §14.4 (guardrails + breaker), §14.6 (Verifier), §14.9 (this hands-on).
- Code: `src/{agent,config,index,instrument,result,verifier}.ts`; `tests/`.
- External: `@anthropic-ai/sdk`, `openai`, `@opentelemetry/*`, `@traceloop/node-server-sdk`, OpenRouter / LiteLLM gateway.
- Cross-chapter: Ch13 (precursor span shape), Ch15 (network-layer policy), Ch16 (cloud + edge OTel).
