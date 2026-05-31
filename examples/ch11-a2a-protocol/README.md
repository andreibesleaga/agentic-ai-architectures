# Chapter 11 — Agent-to-Agent (A2A) Protocol

Notes for Chapter 11 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

A2A is the wire format that lets agents from different teams, frameworks, or organisations actually talk to each other. This folder is the simplest deployable A2A pair so the four primitives (Agent Card, Task, Message, Artifact) are visible on the wire — not hidden behind an SDK.

## Examples

| Project | What it shows |
| ------- | ------------- |
| [`concierge-vendor/`](./concierge-vendor/) | §11.8 — a Purchasing Concierge client + Vendor server (`inventory_check` skill), implemented from scratch on the Node standard library |

## concierge-vendor

`node:http` + native `fetch` + `crypto.randomUUID()`. No `@a2a-js/sdk`. Optional OpenRouter call inside the Vendor's executor generates the natural-language artifact part; without an API key, a deterministic template runs instead.

```bash
cd concierge-vendor
npm install
cp .env.example .env                # OPENROUTER_API_KEY optional
npm test                            # strict typecheck + acceptance suite
```

To run the agents by hand in two shells:

```bash
# Terminal 1
npm run vendor

# Terminal 2
npm run concierge SKU-42
```
