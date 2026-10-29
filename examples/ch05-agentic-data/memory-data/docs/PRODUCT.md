# Agentic Data Stack — Product Design

> Companion document for **Chapter 5** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

## 1. Summary

A small TypeScript pipeline demonstrating three foundational data-stack patterns from Chapter 5 — **Structured Ingestion** (§5.2), the **Dual-Validator Boundary** (§5.3), and the **Hybrid Memory Vault** with alpha/beta/gamma scoring (§5.4). No Docker, no databases — just an `OPENAI_API_KEY` and a Bun/Node runtime. The chapter's larger illustrative listings (live Databricks, live Kafka, live A2A executor) are explicitly deferred; this project is the deterministic in-memory port.

## 2. PRD — Product Requirements

- **Audience.** Anyone building an agent that ingests heterogeneous documents and queries a memory store; the patterns here precede every later chapter's data layer.
- **Problem.** Real ingestion sources (PDFs, web, tabular) expose mismatched shapes; a probabilistic-deterministic boundary needs explicit validation; recency / importance / similarity are competing signals during retrieval.
- **Goals.** (a) one normalised result type across ingestion backends; (b) two schema validators in concert — Zod for LLM-facing, Valibot for high-frequency telemetry; (c) hybrid retrieval that mixes cosine similarity with recency decay + importance weighting; (d) ship with no external services.
- **Non-goals.** Production pgvector / Snowflake / Databricks (deferred to live-services chapters); cross-process synchronisation.
- **Acceptance criteria.** (a) `NormalizedIngestionResult` shape stable across backends; (b) Zod parse errors surface at the agent boundary, Valibot validation passes at high throughput; (c) `alpha·cosine + beta·recency + gamma·importance` retrieval returns expected ordering against fixtures.

## 3. SPEC — Functional & Non-Functional

**Functional**

- `ingestTopic(topic)` — the topmost entry, returning `NormalizedIngestionResult`.
- Zod schemas for LLM input/output; Valibot schemas for tight telemetry loops.
- `HybridMemoryVault` in-memory port: stores `{ id, content, embedding, importance, createdAt }`, scores with weighted alpha/beta/gamma.
- Two small test files covering validation + memory invariants.

**Non-functional**

- Strict TypeScript, ESM, `tsconfig.json#strict: true`.
- One LLM key (`OPENAI_API_KEY`); no database; runs in-memory.
- Deterministic where possible — embeddings cached for tests.

**Out-of-scope**

- Persistent vector store, real-time ingestion, cross-agent memory sharing.

## 4. User Stories

1. *As an agent author, I want one ingestion-result shape so that my downstream nodes don't branch on source type.*
   - Given different inputs (text, PDF stub, web stub), when `ingestTopic` runs, the result conforms to `NormalizedIngestionResult` regardless of source.

2. *As an agent author, I want LLM outputs validated before any tool sees them so that hallucinated shapes don't reach my code.*
   - Given a malformed LLM JSON response, when Zod parses it, the error throws before downstream consumers run.

3. *As an agent author, I want high-frequency telemetry validated cheaply so that I don't pay Zod overhead for every span.*
   - Given thousands of telemetry events per second, when Valibot validates them, throughput stays in the millions/sec range.

4. *As an agent author, I want recency-aware retrieval so that stale memories don't outrank fresh ones at the same similarity.*
   - Given two records with similar cosine but different timestamps, when `HybridMemoryVault.retrieve()` runs, the recent record ranks higher per the beta recency-decay term.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — ingest → validate → store → retrieve.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| Structured Ingestion (§5.2) | `NormalizedIngestionResult` + `ingestTopic` stub |
| Dual-Validator Boundary (§5.3) | Zod + Valibot side-by-side in `src/validation/` |
| Hybrid Memory Vault (§5.4) | `src/memory/hybrid-vault.ts` with alpha/beta/gamma scoring |
| Illustrative listings explicitly deferred | Databricks (§5.6), Kafka (§5.7), A2A (§5.8) — *not* in this repo |
| MindsDB federated lane (§5.6) | Discussed in prose; cited in `MINDSDB_RESEARCH.md` of the audit set |

## 7. Summary

This is the smallest honest illustration of the chapter's three patterns. Every later chapter's data layer leans on one of them: Ch6 reuses the persisted-store contract; Ch7 reuses the validation boundary; Ch9 distributes the memory vault across actors; Ch14 instruments the validators and the vault for cost + accuracy metrics. The chapter's other listings (live Kafka, Databricks, A2A) are framed as production patterns rather than runnable code on purpose.

## 8. References

- Manuscript: Ch5 §5.2 (ingestion), §5.3 (dual-validator), §5.4 (hybrid vault), §5.6 (MindsDB federated lane).
- Code: `src/{agent,memory,validation}/`, `tests/{memory,validation}.test.ts`.
- External: Vercel AI SDK (`ai`, `@ai-sdk/openai`), Zod, Valibot.
- Cross-chapter: Ch6 (buffer), Ch7 (validator wrapper), Ch9 (distributed mem), Ch14 (observability of validators).
