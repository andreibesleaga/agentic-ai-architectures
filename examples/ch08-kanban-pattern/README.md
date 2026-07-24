# Chapter 8 — The Kanban Pattern

Notes for Chapter 8 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

The Kanban pattern makes a multi-agent workflow **visible**: each column is a task state (`TODO` → `DOING` → `BLOCKED` → `AWAITING_VALIDATION` → `REVISE` → `VALIDATED` → `DONE`), cards move across the board as agents work them, and a Human-in-the-Loop (HITL) gate can pause the flow before any irreversible action. This folder is a small multi-agent ETL pipeline built on KaibanJS.

## Examples

| Project | What it shows |
| ------- | ------------- |
| [`multi-agent-etl/`](./multi-agent-etl/) | PDF + Excel ingest → normalisation → compliance review with a HITL approval gate |

## multi-agent-etl

A KaibanJS team that processes a sample PDF invoice and a sample Excel pricing file, reconciles them, and prepares an ERP-ready record — pausing at `AWAITING_VALIDATION` until you approve.

**Two ways to run.** The KaibanJS Playground is the easiest because it shows the live Kanban board; the local CLI is what you ship.

### Option 1 — KaibanJS Playground (visual)

1. Open the [KaibanJS Playground](https://www.kaibanjs.com/#playground).
2. Paste the full contents of `multi-agent-etl/playground_code.js`.
3. Provide the API keys (`OPENAI_API_KEY` or `ANTHROPIC_API_KEY` as an alternative, and `FIRECRAWL_API_KEY`) via the playground env panel or by editing the `env` object in the script.
4. Click **Run** and watch tasks move across columns:
   - `PDF Invoice Extraction` + `XLS Procurement Record Extraction` run first.
   - `Data Normalization and Reconciliation` waits for both to return.
   - `Compliance Review and ERP Load Preparation` stops at `AWAITING_VALIDATION` — approve it in the board.

### Option 2 — Local CLI

```bash
cd multi-agent-etl
npm install
cp .env.example .env                                 # add the required API keys
npm start
```

The CLI prints state transitions and auto-approves the HITL gate after 3 seconds so the pipeline can finish and print the final payload. You won't see the visual board — for that, use the playground.

## What's in the folder

- `multi-agent-etl/playground_code.js` — playground-flavoured script
- `multi-agent-etl/src/index.ts` — local TS CLI variant of the same workflow
- `multi-agent-etl/samples/` — `batch_001.pdf` and `historical_pricing.xlsx`
