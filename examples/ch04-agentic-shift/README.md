# Chapter 4 — The Agentic Shift

Notes for Chapter 4 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

This is where the book stops *describing* agentic patterns (Ch 3) and starts *building* them. The §4.8 hands-on takes one question, wraps a model in a ReAct loop with file-checkpointed state, gives it a tool, and lets it iterate until it answers — no framework, no orchestration library, just the loop itself.

## Examples

| Project | What it shows |
| ------- | ------------- |
| [`research-loop/`](./research-loop/) | §4.8 — minimal autonomous ReAct research agent in plain TypeScript |

## research-loop

A ~150-line ReAct agent that demonstrates the four primitives the chapter names:

| Primitive | Where it lives |
| --------- | -------------- |
| **Tool-Calling** (§4.3) | `src/tools.ts` — Zod-validated tools registered with the Anthropic SDK |
| **The Loop** (§4.4) | `src/loop.ts` — think → act → observe → repeat |
| **State Checkpointing** (§4.6) | `src/checkpoint.ts` — file-backed thread state, resumable mid-run |
| **Actor Model embryo** (§4.7) | thread-id keyed runs that could become per-actor mailboxes |

```bash
cd research-loop
export ANTHROPIC_API_KEY=sk-ant-...
npm install
npm run dev "What is the current status of the EU AI Act's GPAI enforcement timeline?"
```

To resume an interrupted run, pass the same thread ID — the loop replays from its last checkpoint:

```bash
THREAD_ID=my-run npm run dev "..."
```

## What's deliberately not here

- Multi-agent coordination — Chs 8 (Kanban) and 9 (actor mesh).
- Memory architectures — Ch 6.
- Reasoning validators (Soft Symbolic Control) — Ch 7's `validation-reasoning-loop`.
- LLM provider abstraction — this example pins to Anthropic for clarity; Ch 10 covers model-routing.
