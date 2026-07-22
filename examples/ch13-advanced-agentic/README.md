# Chapter 13 — OS-Level Personal Agents & Complex Agentic Systems

Notes for Chapter 13 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

The simplest personal agent that exhibits multiple primitives in the book chapter:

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
  any credentials, a local model could be added.

---

## Run

```bash
cd personal-agent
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

## Where this slots in the book

- The MCP transport pattern and stdio discipline come from
  [Ch12 §12.9](../ch12-mcp-protocol/enterprise-telemetry/).
- The Anthropic tool-use loop pattern comes from
  [Ch04 §4.8](../ch04-agentic-shift/research-loop/).
- The OTel span shape, budget guardrails, and per-channel rate limits get
  upgraded in Ch14 (observable-agent skeleton).
- The policy boundary (allowlist + content safety) gets externalised in Ch15
  (`compliance-proxy`).

## Deeper docs (in the sub-folder)

| File | What's in it |
| ---- | ------------ |
| [`personal-agent/README.md`](personal-agent/README.md) | Full setup, config, usage |
| [`personal-agent/docs/PRODUCT.md`](personal-agent/docs/PRODUCT.md) | Unified product/design summary — requirements, surfaces, architecture |
