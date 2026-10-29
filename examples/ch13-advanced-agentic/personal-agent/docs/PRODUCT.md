# Local Multi-Modal Personal Agent — Product Design

> Companion document for **Chapter 13 §13.10** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

## 1. Summary

The simplest local personal agent that exhibits every Ch13 primitive: a Bun-runtime **multi-channel** orchestrator (Telegram + CLI), feeding a **multi-modal** Anthropic vision model, with a **MCP-bridged filesystem** sandbox bound to `AGENT_HOME`, a **DM-pairing gate** that blocks un-approved senders, **per-run budget** caps (tokens / iterations / wall-clock), and **OTel-shaped span emission** on stderr. Offline-friendly: without an API key the orchestrator runs a scripted two-turn stub so tests and demos work without credentials.

## 2. PRD — Product Requirements

- **Audience.** A developer building a personal-use agent that runs locally on their machine and accepts inputs from chat plus terminal.
- **Problem.** Personal agents need defence-in-depth: filesystem sandboxing, sender approval, runtime budgets, and tracing — without becoming a multi-process distributed system.
- **Goals.** (a) MCP filesystem sandbox refusing paths outside `AGENT_HOME`; (b) pairing-approval gate per sender; (c) typed Budget terminating runaway loops with `budget_exceeded`; (d) OTel-shaped spans on every state transition; (e) offline-runnable tests + demos.
- **Non-goals.** Production telemetry backend (Ch14); multi-tenant; web channel (CLI + Telegram only).
- **Acceptance criteria.** (a) MCP server rejects out-of-`AGENT_HOME` paths *before* the orchestrator sees them; (b) un-paired senders never spend LLM tokens; (c) at 100% budget the orchestrator returns `{ ok: false, reason: "budget_exceeded" }`; (d) every transition emits one JSON span line on stderr; (e) `bun test` passes without `ANTHROPIC_API_KEY` set.

## 3. SPEC — Functional & Non-Functional

**Functional**

- `run(msg, deps)` — orchestrator state machine: pairing.check → llm.call → (tool_use ↻ llm.call) | end_turn | budget_exceeded.
- Channels: `channel-cli.ts` (interactive REPL) + `channel-telegram.ts` (grammY long-polling).
- MCP filesystem client (`fs-mcp.ts`) spawns `@modelcontextprotocol/server-filesystem` bound to `AGENT_HOME`.
- `pairing.ts` — local approval store; new senders require `bun run pair approve <channel> <fromId>` or `bun run pair approve-code <CODE>`.
- `budget.ts` — typed Budget with `BudgetReason` enum; ticks emit spans.
- `telemetry.ts` — JSON span lines on stderr; Ch14 swaps in `@opentelemetry/sdk-node`.

**Non-functional**

- Strict TypeScript; Bun runtime; tests via `bun test`.
- Offline-friendly: scripted LLM stub when `ANTHROPIC_API_KEY` is unset.
- `agent-home/` is a sandbox-root fixture shipped with the project.

**Out-of-scope**

- Real OTel exporter (Ch14); web channel; multi-user pairing store.

## 4. User Stories

1. *As a user, I want the agent to refuse paths outside its sandbox so that a clever prompt can't exfiltrate my home directory.*
   - Given a model request to `read_text_file("/etc/passwd")`, when the MCP server receives it, the request is rejected before reaching the orchestrator.

2. *As a user, I want to approve every new sender so that strangers can't burn my LLM tokens.*
   - Given a Telegram message from an un-paired `fromId`, when the orchestrator runs, no LLM call is made; the response prompts the operator to run `bun run pair approve telegram <fromId>` (or `bun run pair approve-code <CODE>`).

3. *As a user, I want runaway loops to terminate so that I never get a surprise bill.*
   - Given a budget configured for 50 000 tokens / 6 iterations / 30 s, when any cap is hit, the orchestrator stops and returns `budget_exceeded`.

4. *As a developer, I want offline tests so that CI doesn't need credentials.*
   - Given no `ANTHROPIC_API_KEY` is set, when `bun test` runs, the scripted LLM stub produces deterministic two-turn responses and all tests pass.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — orchestrator state machine.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| State-machine orchestrator (§13.10.5) | `src/orchestrator.ts` `run(msg, deps)` |
| Pairing gate (§13.10.1 (a)) | `src/pairing.ts` + pairing.check transition |
| MCP filesystem sandbox (§13.10.1 (b)) | `src/fs-mcp.ts` spawning server-filesystem |
| Budget (§13.10.1 (e)) | `src/budget.ts` Budget + BudgetReason |
| Channel abstraction (§13.10.2) | `src/channel-{cli,telegram}.ts` + `ChannelMessage` type |
| OTel-shaped spans (§13.10.1 (d)) | `src/telemetry.ts` stderr JSON lines |
| Vision-capable model (§13.10.1 (c)) | Anthropic `messages.create` with image content parts |
| Sandbox-root fixture | `agent-home/` directory (default for `AGENT_HOME`) |

## 7. Summary

This is the **operating-system-level personal agent** — the simplest project that exhibits filesystem sandboxing, sender approval, budgets, and tracing under one orchestrator. The repo deliberately implements its own state machine over `@anthropic-ai/sdk` rather than depending on a higher-level agent SDK; the manuscript snippet at §13.10.5 uses `@openai/agents` for educational clarity, and the NOTE there explains the divergence. Ch14 swaps `telemetry.ts` for a real OTel SDK; Ch15 wraps the LLM call in a compliance proxy; Ch16 takes this and scales it across cloud + edge.

## 8. References

- Manuscript: Ch13 §13.10 entire (orchestrator + state machine + listing).
- Code: `src/{orchestrator,budget,pairing,fs-mcp,llm,telemetry,types,channel-cli,channel-telegram,main,pair-cli}.ts`; `src/orchestrator.test.ts`; `agent-home/`.
- External: `@anthropic-ai/sdk`, `@modelcontextprotocol/sdk`, `@modelcontextprotocol/server-filesystem`, `grammy`.
- Cross-chapter: Ch12 (MCP servers), Ch14 (real OTel), Ch15 (governance proxy), Ch16 (cloud + edge scaling).
