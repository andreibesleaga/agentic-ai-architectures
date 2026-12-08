# Multi-Agent ETL — Product Design

> Companion document for **Chapter 8 §8.6-§8.7** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

## 1. Summary

A four-agent ETL pipeline orchestrated on KaibanJS: a PDF extractor, an XLS analyzer, a normalizer, and a compliance auditor moving work items across a visual Kanban board with an explicit Human-in-the-Loop gate before ERP load. Ships both as a hosted-playground script (`playground_code.js`) and as a local CLI variant (`src/index.ts`) that points at the same sample assets.

## 2. PRD — Product Requirements

- **Audience.** A team building agentic data pipelines who needs visible, governable orchestration — not just a pile of async functions.
- **Problem.** Multi-agent execution becomes opaque fast; debugging which agent stalled, which task is blocked, and which step needs human approval requires shared state machines and a visual board.
- **Goals.** (a) one shared state machine across agents; (b) HITL approval before high-stakes side-effects; (c) typed task contracts (input → output) between agents; (d) one demo that runs in the hosted KaibanJS playground and another that runs locally against the same assets.
- **Non-goals.** A hardened production ETL connector; full type coverage of the KaibanJS surface (the chapter's focus is the pattern, not the library types).
- **Acceptance criteria.** (a) the playground script runs end-to-end in `kaibanjs.com/#playground`; (b) the CLI variant runs against the GitHub-raw `batch_001.pdf` + `historical_pricing.xlsx` (or overridden URLs); (c) the HITL checkpoint blocks the final ERP-load task until approved; (d) BLOCKED tasks surface on the Kanban board.

## 3. SPEC — Functional & Non-Functional

**Functional**

- Four agents — Extraction Alpha (PDF parser), Spreadsheet Analyzer, Normalizer, Compliance Auditor — each with a name/role/goal and a typed Task input/output contract.
- One `Team({ agents, tasks, env })` instance owning the board.
- A `HITL` task at the end gates the ERP write.
- Two entry points: `playground_code.js` and `src/index.ts`. Both feed the KaibanJS data tools GitHub-raw asset URLs (HTTP fetch); `src/index.ts` allows an `INVOICE_PDF_PATH` / `PRICING_XLS_URL` override.

**Non-functional**

- KaibanJS state machine names: `TODO / DOING / BLOCKED / DONE` (plus `AWAITING_VALIDATION` / `VALIDATED` for the HITL gate).
- `@ts-nocheck` in `src/index.ts` — KaibanJS' published types are loose; the example focuses on the Kanban pattern rather than third-party type ergonomics.
- Two API keys needed for the CLI variant: `OPENAI_API_KEY` and `FIRECRAWL_API_KEY`.

**Out-of-scope**

- Persistent board state across runs; multi-team coordination; production-grade error retry policies.

## 4. User Stories

1. *As an operator, I want a visual board so that I can see which agent is stalled.*
   - Given the team is running, when a task moves to `DOING` then `BLOCKED`, the playground board shows a red BLOCKED card.

2. *As an operator, I want a HITL approval before ERP write so that automation never commits unverified data.*
   - Given the HITL task is pending, when no human has approved, the final ERP-load task does not run; when approved, the team proceeds.

3. *As an operator, I want typed task contracts so that agents fail at the contract boundary, not after side effects.*
   - Given a task expects `{ items: PricingRow[] }`, when the upstream agent returns malformed data, the task fails before the downstream agent reads it.

4. *As an operator, I want one demo to work without local setup so that I can learn the pattern in 5 minutes.*
   - Given a browser and the hosted KaibanJS playground URL, when the snippet is pasted, the demo runs against the GitHub-raw sample files without any local install.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — pipeline + HITL gate.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| Kanban state machine (§8.2) | KaibanJS' `TODO/DOING/BLOCKED/DONE` columns |
| Agent / Task / Team (§8.1) | `new Agent(...) × 4` + `new Task(...) × N` + `new Team(...)` |
| Human-in-the-Loop gate (§8.5) | Final HITL task before ERP-load step |
| Tool integration (§8.3) | `PdfSearch` + `Firecrawl` from `@kaibanjs/tools` (the CLI variant takes `Firecrawl` from `src/firecrawl-v2.ts`, the same tool on Firecrawl's v2 API) |
| Sample assets | `samples/batch_001.pdf`, `samples/historical_pricing.xlsx`, `samples/generate_samples.js` |

## 7. Summary

The pipeline is intentionally small but visible: every step is a card moving across columns; every blocked card is human-actionable. Ch9 (`kaiban-distributed`) scales this pattern across actor processes with Redis/Kafka; Ch15 (`compliance-proxy`) is the production-grade alternative when board visibility is enough but external governance is not. The chapter trades type rigour for pattern clarity (`@ts-nocheck`); the pedagogical point is the Kanban orchestration, not framework typing.

## 8. References

- Book: Ch8 §8.1 (architectural foundations), §8.2 (state machine), §8.5 (HITL), §8.6-§8.7 (this hands-on).
- Code: `playground_code.js` (hosted), `src/index.ts` (CLI), `samples/`.
- External: KaibanJS playground at `https://www.kaibanjs.com/#playground`; KaibanJS docs.
- Cross-chapter: Ch3 §3.3.4 (multi-agent collaboration), Ch9 (distributed scaling), Ch10 (team archetypes), Ch15 (governance proxy).
