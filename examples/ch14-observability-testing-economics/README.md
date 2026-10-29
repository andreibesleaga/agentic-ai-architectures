# Chapter 14 — Observability, Testing, Economics

Notes for Chapter 14 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

Chapter 14 covers the three engineering disciplines you need to keep an agentic system from quietly turning into a money fire: **observability** (you can see what it did), **testing** (you can catch what it might do wrong), and **economics** (you can stop it before the bill goes vertical). The hands-on is a small instrumented autonomous agent.

---

## §14.1 Why traditional APM misses agentic failure

Datadog, New Relic, Dynatrace are great at *latency* and *error rate*. They are useless against the dominant agentic failure modes: silent semantic drift, sycophancy, plan-rejection oscillation, runaway token spend on a single user turn. The chapter starts from this gap and builds outward.

## §14.2 OpenTelemetry + the GenAI semantic conventions

- **§14.2.1 The five-level span hierarchy** — Session → Conversation → Task → Step → Tool-call. Each level is a span; the chapter walks through the standard attributes (`gen_ai.system`, `gen_ai.request.model`, `gen_ai.usage.input_tokens`, etc.) emitted at each level.
- **§14.2.2 Standardised attributes worth recording** — including prompt-text sampling, tool-call shapes, response-quality signals.
- **§14.2.3 Privacy and sampling** — PII redaction at the span exporter, head-based sampling for cost control, tail sampling for failure capture.

## §14.3 SaaS observability platforms

A tour of LangSmith, Langfuse, Arize Phoenix, Helicone, Braintrust, Patronus AI — what each does well and where the boundary with general APM lies.

## §14.4 Cost guardrails: from alerting to active control

- **§14.4.1 Minimum viable budget guardrails** — per-user, per-session, per-tenant token caps; tripwires at 50 / 80 / 100% of budget.
- **§14.4.2 Pre-step reservation** — predictive cost control: estimate the next step's cost before authorising it.
- **§14.4.3 The cost optimisation playbook** — six levers:
  - **14.4.3.1 Token reduction at the prompt layer** — context distillation; prompt compression.
  - **14.4.3.2 Model routing + hybrid SLM swarms** — small model for the 80% of easy tasks; frontier for the rest (see Ch 10 §10.3).
  - **14.4.3.3 Inference-time discounts** — batch APIs; cache hits; off-peak pricing tiers.
  - **14.4.3.4 Architectural cost levers** — sub-agent delegation; mcp-compressor; speculative execution.
  - **14.4.3.5 FinOps for audit and allocation** — per-team chargeback, per-feature unit economics.
  - **14.4.3.6 Engineering hints that compound** — small habits that pay off over months.

## §14.5 Circuit breakers (deterministic interventions)

When a guardrail trips, what do you actually do? Three patterns: **soft brake** (warn + continue), **hard brake** (halt and require human re-authorisation), **graceful degrade** (fall back to a cheaper model). Same shape as classical electrical-engineering circuit breakers, applied to token spend and tool calls.

## §14.6 Agentic evals

- **§14.6.1 The Verifier Agent pattern** — a separate agent whose only job is to score another agent's output against a rubric. The production form of the §3.4.1 Evaluator-Optimizer.
- **§14.6.2 Adversarial consensus + Byzantine tolerance** — when verifiers can disagree, you need a quorum rule; "Byzantine" because some verifiers may be adversarial (poisoned, biased, or just wrong).
- **§14.6.3 The pragmatic definition of "zero hallucination"** — what it actually means in production (target error rate; bound on the worst case; explicit refusal paths).

## §14.7 Fallback routing + durable suspension

When the primary path fails, route to a fallback. When the fallback also fails, **suspend** the task in a durable queue with enough state to resume later — possibly with a human in the loop. This is where the §4.6 dehydrate/rehydrate HITL gate from Ch 4 meets a real cost-and-failure framework.

## §14.8 The machine-to-machine economy

- **§14.8.1 Agent Payments Protocol (AP2)** — the standard for one agent authorising another to spend money on a human's behalf, with strict spending limits and revocability.
- **§14.8.2 The x402 protocol** — HTTP 402 ("Payment Required") finally has a use: agents can quote a price for a tool call, which the caller's wallet pays before execution.
- **§14.8.3 Coinbase AgentKit** — programmable agentic wallets with on-chain spending controls.

## §14.9 Hands-on: a simple observable autonomous agent

The runnable port of §14.9 lives in [`observable-agent/`](./observable-agent/) — a ~370 source-LOC bun + TypeScript project against OpenRouter that materialises every primitive the chapter names. Verified: 12 offline unit tests pass, 1 live test passes against real Gemini Flash + GPT-4o-mini, typecheck clean, `src/` and `tests/` prettier-clean.

| Project | What it shows |
| ------- | ------------- |
| [`observable-agent/`](./observable-agent/) | ReAct loop + OTel three-span hierarchy (`agent.execute` → `agent.plan` → `verifier.check`) + hard guardrails (`MAX_TOKENS=50_000`, `MAX_ITERATIONS=8`, `MAX_WALL_CLOCK_MS=30_000`) + circuit breaker (degrade @ 75 % of budget) + Verifier Agent on a different SDK + model family (Anthropic SDK calling `openai/gpt-4o-mini` while the loop runs `google/gemini-2.5-flash`). Console exporter by default; set `OTEL_EXPORTER_OTLP_ENDPOINT` to wire any backend from §14.3. |

Quick start:

```bash
cd observable-agent
bun install
cp .env.example .env && $EDITOR .env        # set OPENROUTER_API_KEY
bun run src/index.ts "What is 2+2? End with FINAL: <answer>."
```

12 offline unit tests cover the budget guards, the circuit breaker, the verifier verdict-parsing, and the full happy/reject loops. An opt-in `bun run test:live` exercises the real OpenRouter API. Read [`observable-agent/README.md`](./observable-agent/README.md) for the PRD from §14.9.1 (lightly adapted; see its fidelity note), the architecture diagram, and the cross-chapter ties.

What is deliberately absent (mirroring §14.9.5): no AP2 / x402 / AgentKit, no durable suspension, no full RAG/L4 retrieval span, no compliance-proxy enforcement.
