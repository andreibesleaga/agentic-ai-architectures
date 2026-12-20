# Customer Support Resolution System

Chapter 1 reference implementation — an orchestration demo that shows how LangGraph.js, CopilotKit, and MCP work together in one TypeScript monorepo. A supervisor agent triages user inquiries and routes them to four specialised domain workers, each built with TypeScript functions to demonstrate predictability and robust typed contracts.

A real deployment must tell users they are talking to an AI system (EU AI Act Article 50(1)).

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **customer-support**.

![Screenshot](./docs/screenshot.png)

---

## Framework mapping

| Concern | Library |
| ------- | ------- |
| Orchestration (supervisor) | LangGraph.js — `StateGraph` with conditional routing |
| Hardware / Scheduling / FAQ workers | TypeScript workflows (deterministic step-chaining + Zod) |
| Billing worker | Native function calling pattern |
| LLM calls | Vercel AI SDK + OpenRouter (free model router) |
| Database connectivity | MCP server with 9 tools wrapping SQLite (stdio transport) |
| Generative UI | CopilotKit + AG-UI protocol over SSE — 4 interactive React widgets |
| Tracing | LangSmith |

## Workflow

```
Customer message ─▶ Supervisor: triage (LLM → DomainEnum)
                       │
       ┌───────────────┼───────────────┐
       │               │               │
  hardware        billing          scheduling          faq
  (TS Func)      (TS Func)        (TS Func)        (TS Func)
       │               │               │              │
       └─── money involved? ───┐       │              │
       │                       │       │              │
       no                     yes      │              │
       │                       │       │              │
       ▼                       ▼       ▼              ▼
  SSE widget          HITL gate    AppointmentScheduler  WarrantyStatusCard
                  (Manager approves / rejects)
                       │
                resolved / rejected
```

## Quick start

```bash
pnpm install
pnpm build
pnpm db:seed
pnpm dev                                    # http://localhost:3000
```

In the UI:
1. Enter a **Client ID** (e.g., `CLT-001`).
2. Type a support message (e.g., "My laptop screen is cracked").
3. The **AgentIndicator** shows which specialist is working.
4. Interactive widgets appear in the chat for the action you need.
5. Switch to the **Manager** tab to approve or reject money-involving claims.

## Prerequisites

- Node.js 22+
- pnpm 9+ (`corepack enable && corepack prepare pnpm@latest --activate`)
- OpenRouter API key (free tier — [openrouter.ai](https://openrouter.ai))
- LangSmith API key (optional, for tracing)

```bash
cp .env.example .env.local                  # set OPENROUTER_API_KEY
```

## Tests

```bash
pnpm test                                   # 69 unit tests, no API needed
pnpm test:watch
```

E2E suite (requires Docker):

```bash
docker compose up -d --build
curl http://localhost:3000/api/health
pnpm test:e2e
docker compose down
```

E2E covers: health check, four domain golden paths, input validation, edge cases, HITL approve/reject, SSE protocol compliance, concurrent access.

## Docker deploy

```bash
docker compose up -d --build
```

Two-stage build on `node:22-alpine`: `deps` (pnpm install; `python3`, `make` and `g++` compile
`better-sqlite3`, which publishes no prebuilt binaries) → `builder` (compile 5 packages + Next.js + seed
SQLite), which also runs the app with `pnpm --filter web start` on port 3000.

## Project structure

```
apps/web/                       Next.js 16 App Router + components
  app/api/                      chat (SSE), approve, approvals, health
  components/                   ChatWidget, AgentIndicator, ManagerPanel + 4 widgets
packages/
  contracts/                    Zod schemas (7 files)
  entities/                     Business rules (warranty, claim, appointment, customer)
  use-cases/                    Supervisor graph, triage, 4 workflows, HITL gate
  adapters/                     LLM gateway, MCP client, AG-UI presenters, controllers
  infrastructure/               SQLite, MCP server (9 tools), OpenRouter, LangSmith
tests/unit/                     69 unit tests · 15 files
tests/integration/              E2E tests · 5 files (Docker)
docs/PRODUCT.md                  Unified product/design summary
```

The architecture follows the Clean dependency rule — `apps → adapters → use-cases → entities → contracts`, with `infrastructure` plugged in via interfaces. Nothing points outward.

## How it aligns with Chapter 1

| Pattern | Choice | Why |
| ------- | ------ | --- |
| Multi-agent routing | LangGraph.js | `StateGraph` with conditional edges is the canonical supervisor shape |
| Deterministic workflows | TypeScript step-chaining | Zod-validated steps make execution predictable |
| Strong contracts | Native function pattern | Proves predictable inputs and outputs |
| Database connectivity | MCP | Standard protocol; 9 tools wrap SQLite |
| Generative UI | CopilotKit + AG-UI | Event-based SSE with dynamic widget rendering |
| LLM abstraction | Vercel AI SDK + OpenRouter | Provider-agnostic + free model routing |
| Clean Architecture | pnpm + Turborepo monorepo | Enforces dependency rule; contracts shared across all packages |

## License

MIT.
