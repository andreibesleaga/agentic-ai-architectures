# Chapter 5 — The Agentic Data Stack

Notes for Chapter 5 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

Every boundary between a probabilistic component (an LLM) and a deterministic one (a tool, a database, another agent) needs a schema. This folder is a small TypeScript pipeline that demonstrates three foundational data-stack patterns the chapter teaches — no Docker, no databases, just an `OPENAI_API_KEY`.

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
cd memory-data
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

**Phase 2** — embed the query *"hybrid memory scoring with recency decay"* and retrieve the top-3 stored briefs ranked by the hybrid alpha/beta/gamma score (formula in [`memory-data/README.md`](memory-data/README.md#what-the-demo-does)).

## Deeper docs (in the sub-folder)

| File | What's in it |
| ---- | ------------ |
| [`memory-data/README.md`](memory-data/README.md) | Full setup, config, usage |
| [`memory-data/docs/PRODUCT.md`](memory-data/docs/PRODUCT.md) | Unified product/design summary — requirements, surfaces, architecture |
