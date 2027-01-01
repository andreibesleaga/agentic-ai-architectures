# Customer Support — Product Design

> Companion design summary for **Chapter 1** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*. Self-contained: this is the single design doc for the example — the book chapter carries the teaching, the code carries the detail.

## 1. Summary

A pnpm + Turborepo monorepo demonstrating an enterprise customer-support agent with an **explicit supervisor / worker topology** — hexagonal architecture under `packages/`, a runnable Next.js web app under `apps/web`, and a Docker Compose + Railway deployment surface. The chapter cites this project as the canonical example of the hierarchical "supervisor + specialists" pattern that Ch10 returns to as the textbook supervisor archetype.

## 2. Product requirements

- **Audience.** A support-operations team running tier-1 ticketing on agents, with escalation to human specialists for complex cases.
- **Problem.** Generic chat agents miss organisational context — the policies, the routing rules, the customer history; bespoke routing logic becomes a hand-maintained switch statement.
- **Goal.** A *supervisor* agent that triages every inbound and a small set of *specialist* agents (billing, faq, hardware, scheduling) it delegates to, with explicit handoff contracts.
- **Non-goals.** Replacing the support team; full CRM integration (this project stops at the routing layer); voice channel.
- **Acceptance criteria.** Any ticket reaches a specialist or a human in ≤2 hops; the supervisor never answers outside its policy scope; irreversible actions are gated by an approval; the full workspace test suite passes (`pnpm test`).

## 3. Surfaces

- pnpm workspace at the project root; packages under `packages/{adapters, contracts, entities, infrastructure, use-cases}`.
- Web app under `apps/web` (Next.js 16).
- API routes under `apps/web/app/api/{approvals, approve, chat, health}`.
- Deployment: `Dockerfile`, `docker-compose.yml`, `railway.toml`. Railway [no longer reads `railway.toml`](https://docs.railway.com/config-as-code): for a Railway service, set the Root Directory to `/examples/ch01-landscape/customer-support`, Healthcheck Path `/api/health`, Healthcheck Timeout `300` seconds and Restart Policy On Failure (10 restarts) in the service settings.

## 4. User Stories

1. *As a customer, I want to ask any question and be routed to the right specialist so that I never get a wrong answer from a generic agent.*
   - Given an inbound message, when the supervisor classifies intent, it dispatches to the matching specialist agent or to a human-handoff queue.

2. *As a support engineer, I want explicit handoff contracts between agents so that I can debug why a ticket landed where it did.*
   - Given a ticket trace, when I inspect the audit log, every agent-to-agent handoff carries `from`, `to`, `reason`, and the classified intent.

3. *As an operator, I want approvals before any irreversible action so that the agent never refunds a customer without a human signing off.*
   - Given a refund-issuance attempt, when the approvals endpoint is hit, the action is held until approved via the `/api/approve` route.

4. *As a release engineer, I want a one-command bring-up so that local dev mirrors prod deployment.*
   - Given Docker is installed, when `docker compose up` runs, the web app + dependent services boot together.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — ticket flow + approval gate.**

![Runtime](runtime.png)

**Components — hexagonal layers.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| Hierarchical team (Ch10 supervisor archetype) | `packages/use-cases/` — supervisor + specialists |
| Hexagonal architecture | `packages/{entities, use-cases, adapters, infrastructure, contracts}` |
| Web entry / handoff (Ch1 §1.6) | `apps/web/app/api/{chat, approve, approvals, health}/route.ts` |
| Deployment surface | `Dockerfile`, `docker-compose.yml`, `railway.toml` |
| Build orchestration | `turbo.json`, `pnpm-workspace.yaml` |

## 7. Why it matters

This is the **largest Ch1 example** and the most production-shaped: a pnpm monorepo with hexagonal layering, a runnable Next.js front-end, and explicit supervisor/specialist agents. Ch10 returns to this topology as the textbook supervisor archetype; Ch15's `compliance-proxy` could plug into the API routes here as a network-level policy boundary.

## 8. References

- Book: Ch1 §1.6 (the three Ch1 projects), Ch10 §10.1 (supervisor archetype).
- Code: `apps/web/`, `packages/*/`, root `Dockerfile` / `docker-compose.yml` / `turbo.json`.
- Cross-chapter: Ch10 (topologies), Ch15 (governance proxy), Ch2 (toolchain).
