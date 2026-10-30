# Chapter 5 — The Agentic Data Stack

Notes for Chapter 5 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

Every boundary between a probabilistic component (an LLM) and a deterministic one (a tool, a database, another agent) needs a schema. This folder is a small TypeScript pipeline that demonstrates three foundational data-stack patterns the chapter teaches — no Docker, no databases, just an `OPENAI_API_KEY`.

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **ch05-agentic-data**.

![Screenshot](./docs/screenshot.png)

---

## What's in here

| Pattern | § | What it shows |
| ------- | - | ------------- |
| **Structured Ingestion** | 5.2 | `NormalizedIngestionResult` — one shape for every ingestion backend |
| **Dual-Validator Boundary** | 5.3 | Zod for LLM-facing schemas + Valibot for high-frequency telemetry |
| **Hybrid Memory Vault** | 5.4 | alpha/beta/gamma scoring: cosine similarity + recency decay + importance weight |

Stack: Vercel AI SDK (`ai`, `@ai-sdk/openai`) · Zod · Valibot · in-memory hybrid vault (pure TS port of the chapter's pgvector SQL).

## Quick start

```bash
npm install
cp .env.example .env                # set OPENAI_API_KEY=sk-...
npm start                           # runs the demo
npm test                            # 28 tests across 2 files, no API calls
npm run typecheck
```

## What the demo does

Two phases. **Phase 1** — for each of three topics (`vector databases`, `schema validation`, `knowledge graphs`):
1. Build a `NormalizedIngestionResult` (§5.2).
2. Call `gpt-4o-mini` via `generateObject` to produce a Zod-validated `ResearchBrief` (§5.3).
3. Emit `TASK_STARTED → TOOL_INVOKED → TASK_COMPLETED` telemetry events validated with Valibot (§5.3).
4. Generate a 1536-dim embedding and store in the `HybridMemoryVault` (§5.4).

**Phase 2** — embed the query *"hybrid memory scoring with recency decay"* and retrieve the top-3 stored briefs ranked by:

```
score = 0.70 · cosine_similarity
      + 0.20 · exp(-0.00005 · age_seconds)     ← recency decay
      + 0.10 · (importance / 10)               ← explicit weight
```

The three weights (alpha, beta, gamma) are intentionally exposed — a compliance agent leans on `importance`; a chat assistant leans on `recency`. Tuning belongs with the architect, not buried in the DB layer.

## Project layout

```
src/
├── index.ts                 Demo runner — two-phase pipeline
├── types.ts                 NormalizedIngestionResult (§5.2)
├── validation/schemas.ts    ResearchBriefSchema (Zod) + AgentTelemetryEventSchema (Valibot)
├── memory/hybrid-vault.ts   HybridMemoryVault with alpha/beta/gamma scoring (§5.4)
└── agent/research-agent.ts  Vercel AI SDK integration, embeddings, telemetry
tests/
├── validation.test.ts       Zod + Valibot schema tests (no API calls)
└── memory.test.ts           Hybrid vault unit tests (no API calls)
```

## Why two validators?

- **Zod** — object-style, `.describe()` hints compile to JSON Schema so `generateObject` can guide the LLM. Use for LLM input/output and other places where a single explicit schema matters more than raw throughput.
- **Valibot** — functional, tree-shakeable (<1 KB), composable. Use for the thousands of internal telemetry events per second.
