# research-loop

Chapter 4 §4.8 — an autonomous ReAct research agent in plain TypeScript. No orchestration framework; the whole loop fits in under 150 lines.

| Pattern | Where it lives |
| ------- | -------------- |
| **Tool-Calling / ACI** | `src/tools.ts` — Zod schema validates at the boundary |
| **ReAct Loop** | `src/loop.ts` — `while (iter < MAX_ITER)` with Thought → Act → Observe |
| **State Checkpointing** | `src/checkpoint.ts` — JSON file written after every super-step |
| **Actor Model embryo** | each `threadId` owns its private state; no shared mutable globals |

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **research-loop**.

![Screenshot](./docs/screenshot.png)

---

## Prerequisites

- Node.js ≥ 20
- An Anthropic API key

```bash
export ANTHROPIC_API_KEY=sk-ant-...
```

## Run

```bash
npm install

npm run dev                                          # tsx, no build step
npm start                                            # compiles to dist/ then runs

npm run dev "How does ReAct differ from Chain-of-Thought?"
```

Default question: *"What is the current status of the EU AI Act's GPAI enforcement timeline?"*

## Resume from a checkpoint

Every iteration writes `checkpoints/<thread-id>.json`. To resume a crashed or interrupted session, pass the same thread ID:

```bash
THREAD_ID=<previous-id> npm run dev "your original question"
```

The loop reloads the message history and continues from where it left off.

## Tests

```bash
npm test                                             # vitest run
npm run test:integration                             # hits the live Anthropic API
```
