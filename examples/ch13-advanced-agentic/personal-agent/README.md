# Ch13 §13.10 — Local Multi-Modal, Multi-Channel Bun Agent

Notes for Chapter 13 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

A real deployment must tell users they are talking to an AI system (EU AI Act Article 50(1)).

The simplest agent that exhibits every primitive in the book chapter:

- Local orchestrator on **Bun** (Node-compatible).
- **Multi-channel** — a Telegram adapter (grammY long-polling) and a CLI
  adapter, both feeding the same orchestrator.
- **Multi-modal** — text + image inputs forwarded to a vision-capable model.
- **MCP-bridged filesystem**, bound to a single allowed directory
  (`AGENT_HOME`, defaults to `./agent-home/` — a sandbox-root fixture
  shipped with the project). The MCP server itself enforces the sandbox
  boundary — paths outside it are rejected, never read.
- **DM-pairing gate** — new senders are blocked until the operator approves
  them locally; no LLM tokens are spent on un-paired senders.
- **Per-run budget** — token + iteration + wall-clock caps terminate
  runaway loops with a typed `budget_exceeded` reason.
- **OTel-shaped spans** — every state transition emits a JSON span line on
  stderr (Ch14 swaps in the real `@opentelemetry/sdk-node`).
- **Offline-friendly** — without `ANTHROPIC_API_KEY` the orchestrator runs a
  scripted two-turn stub so `bun test` and `bun start` both work without
  any credentials.

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **ch13-advanced-agentic**.

![Screenshot](./docs/screenshot.png)

---

## Run

```bash
bun install
cp .env.example .env

# CLI channel only (no credentials needed):
bun start
> what's in notes.md?
[offline mode] You asked: "what's in notes.md?". The file contains:
# Project Notes
…

# With Telegram + a real model:
ANTHROPIC_API_KEY=sk-ant-… TELEGRAM_BOT_TOKEN=…:… bun start
```

DM the bot from a new Telegram account. The bot replies with a pairing code;
approve it on the host:

```bash
bun run pair approve telegram <your-telegram-user-id>
# or, using the issued code:
bun run pair approve-code AB12CD
bun run pair list
```

After approval, every subsequent message — text or photo — runs through the
orchestrator and answers can ground in `AGENT_HOME`.

## Test

```bash
bun run test
```

Runs `tsc --noEmit` (strict) then `bun test src/orchestrator.test.ts`, which
mocks the LLM, FS, and pairing dependencies and pins every §13.10.1 acceptance
criterion:

- **(a)** Pairing gate — an un-paired sender returns `pairing_required` and
  triggers **zero** LLM and FS calls.
- **(b₁)** Happy path — approved sender + `read_text_file` tool dispatch →
  final answer quotes the file contents.
- **(b₂)** Sandbox boundary — a path containing `..` is rejected by the FS
  layer; the orchestrator surfaces it as `tool_result.is_error: true` and
  the next LLM turn produces a refusal, **not** raw bytes.
- **(c)** Image path — a `ChannelMessage` with `imageBase64` produces an
  Anthropic `image` content block on the wire with the correct `media_type`.
- **(d)** Span discipline — the trace records `pairing.check`, `llm.call`,
  `tool.read_text_file`, and `result` in that order.
- **(e)** Budget cap — an always-`tool_use` LLM stub is halted at
  `maxIterations` with `reason: "budget_exceeded"`.

## Architecture (mirrors the §13.10.4 state diagram)

```
ChannelMessage ─► pairing.check ─► (rejected) pairing_required
                       │
                       ▼ (approved)
                  llm.call ────────────────► result (ok)
                       │ (tool_use)
                       ▼
              tool.read_text_file (MCP) ──► back to llm.call
                       │
                       ▼ (sandbox reject / budget exhaust)
                 tool_error / budget_exceeded
```

Every arrow above corresponds to one `telemetry.span(name, attrs, fn)` call
in [src/orchestrator.ts](src/orchestrator.ts).

## File map

| File | Responsibility |
|---|---|
| [src/main.ts](src/main.ts) | Entry — boots MCP FS client, wires channels, installs SIGINT/SIGTERM. |
| [src/orchestrator.ts](src/orchestrator.ts) | Load-bearing tool-use loop with budget + telemetry. |
| [src/llm.ts](src/llm.ts) | Anthropic SDK wrapper + deterministic offline fallback. |
| [src/fs-mcp.ts](src/fs-mcp.ts) | MCP filesystem client (stdio to `@modelcontextprotocol/server-filesystem`). |
| [src/pairing.ts](src/pairing.ts) | DM-pairing manager (JSON-file allowlist). |
| [src/pair-cli.ts](src/pair-cli.ts) | Operator CLI — `bun run pair approve …`. |
| [src/channel-cli.ts](src/channel-cli.ts) | stdin/stdout channel adapter. |
| [src/channel-telegram.ts](src/channel-telegram.ts) | grammY long-polling Telegram adapter (text + photo). |
| [src/budget.ts](src/budget.ts) | Token / iteration / wall-clock caps. |
| [src/telemetry.ts](src/telemetry.ts) | OTel-shaped JSON span emitter (stderr). |
| [src/types.ts](src/types.ts) | Shared `ChannelMessage`, `AgentResult`, `Span`. |
| [src/orchestrator.test.ts](src/orchestrator.test.ts) | Acceptance suite (a)–(e). |

## Differences from the book's snippet (§13.10.5)

The book's 50-line skeleton uses `@openai/agents` as the orchestration
SDK. This port makes a few deliberate, small substitutions:

1. **Agent SDK — `@anthropic-ai/sdk` with a hand-rolled tool-use loop.** The
   loop is ~60 lines in [orchestrator.ts](src/orchestrator.ts) and gives us
   native vision + tool-use through one Messages API. Matches the
   [ch04 research-loop](../../ch04-agentic-shift/research-loop/) pattern
   already proven in this repo.
2. **Runtime — Bun, not Node.** No `tsx`, no `tsc` build step. The
   TypeScript source files are the artifact. Matches the
   [ch12 enterprise-telemetry](../../ch12-mcp-protocol/enterprise-telemetry/)
   sibling example.
3. **Filesystem tool — `read_text_file`, not `read_file`.** The MCP
   `server-filesystem` package exposes `read_text_file` /
   `read_media_file` / `list_directory` (per the
   [official server README](https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem));
   `read_file` is not the actual tool name.
4. **Budget enforcement.** The book's `runConfig.maxTokens /
   maxIterations / maxWallClockMs` is implemented as the explicit
   [`Budget`](src/budget.ts) class so a runaway loop terminates with a typed
   reason instead of an unbounded fetch.
5. **OTel.** The book references SDK-emitted spans; this example emits
   structured JSON to stderr with the same `(name, attrs, ms)` shape. Ch14
   swaps in `@opentelemetry/sdk-node` — call sites in
   [orchestrator.ts](src/orchestrator.ts) do not change.
6. **Second channel.** The book names a Discord adapter as
   "structurally identical" but never implements one. This example ships a
   CLI adapter as the second channel — same `(fromId, channel, sessionId,
   text, imageBase64?, reply)` shape — so the orchestrator is exercised
   end-to-end in `bun test` without an external token.
7. **Pairing CLI.** The book calls `openclaw pairing approve …` (an
   external NemoClaw tool). This example ships a ~70-line local equivalent
   in [pair-cli.ts](src/pair-cli.ts) that writes to `pairing.json`.
8. **Out of scope.** OmniParser screen-parsing (§13.5.2), Anthropic
   Computer Use, NVIDIA OpenShell sandbox creation, evolutionary swarms,
   AP2 wallet — those build on this chassis but are out of scope for the
   simplest example, as the §13.10.1 PRD explicitly states.

## Telegram setup, end to end

1. Talk to [@BotFather](https://t.me/BotFather), `/newbot`, copy the token.
2. `TELEGRAM_BOT_TOKEN=…:… bun start`.
3. DM your bot. It replies with a pairing-required message + your user id.
4. `bun run pair approve telegram <your-id>`.
5. DM the bot again — it now answers from `AGENT_HOME`.
6. Send a screenshot — the bot describes it (requires a real
   `ANTHROPIC_API_KEY`; offline mode ignores the image).

## Where this slots in the book

- The MCP transport pattern and stdio discipline come from
  [Ch12 §12.9](../../ch12-mcp-protocol/enterprise-telemetry/).
- The Anthropic tool-use loop pattern comes from
  [Ch04 §4.8](../../ch04-agentic-shift/research-loop/).
- The OTel span shape, budget guardrails, and per-channel rate limits get
  upgraded in Ch14 (observable-agent skeleton).
- The policy boundary (allowlist + content safety) gets externalised in Ch15
  (`compliance-proxy`).
- The Kubernetes Agent Sandbox wrap of this same orchestrator is the Ch16
  §16.7 hands-on.
