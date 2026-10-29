# Concierge / Vendor — A2A Product Design

> Companion document for **Chapter 11 §11.8** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

## 1. Summary

A minimal A2A v1.0 client/server pair — a Vendor server publishing an `inventory_check` skill via Agent Card + JSON-RPC + SSE, and a Concierge client that resolves the Vendor's Agent Card, sends a typed message, and consumes the streamed Artifact. Implemented with **Node stdlib only** (`node:http`, `node:crypto`, `fetch`) as a deliberate dependency-free port of the same protocol shape the `@a2a-js/sdk` provides in the manuscript snippet.

## 2. PRD — Product Requirements

- **Audience.** Two agent teams that need to interoperate across organisations without sharing code or sharing an SDK.
- **Problem.** Bespoke RPC contracts couple agent teams to each other's source code; switching SDKs becomes a rewrite. A2A standardises the wire format so any two compliant agents can talk.
- **Goals.** (a) implement the four A2A primitives — Agent Card, Task, Message, Artifact; (b) JSON-RPC over HTTP for control; (c) SSE for streamed responses; (d) zero dependencies so a reader can read every byte.
- **Non-goals.** Authentication beyond bearer tokens (production needs proper OAuth); persistence beyond in-memory TaskStore; full A2A spec coverage (push notifications are stubbed).
- **Acceptance criteria.** (a) `GET /.well-known/agent-card.json` returns a v1.0-compliant Agent Card; (b) a Concierge message produces both an `inventory-status` Artifact and a terminal `status-update {kind:"completed"}` event; (c) message + artifact carry `text` and `data` parts; (d) `tsc --noEmit` strict passes with zero diagnostics.

## 3. SPEC — Functional & Non-Functional

**Functional**

- `vendor.ts` — `createServer()` handler: `GET /.well-known/agent-card.json`, `POST /a2a` (JSON-RPC 2.0).
- Skills: one `inventory_check` skill with `inputModes: ["text"]`, `outputModes: ["text","data"]`.
- `concierge.ts` — `runConcierge({ baseUrl, bearer, productId })`: fetch the Agent Card, send `message/stream`, iterate over SSE events, return `{ taskId, artifact, observedStates }` (the artifact carries the structured `data` part).
- Hand-rolled types in `src/types.ts`: `AgentCard, Artifact, DataPart, TextPart, JsonRpcRequest, StreamEvent, Skill, AgentInterface`.

**Non-functional**

- Strict TypeScript, NodeNext resolution, `tsc --noEmit` exit 0.
- Bearer auth: `Authorization: Bearer <token>` injected by the Concierge's `fetch` wrapper.
- Zero runtime dependencies; `tsx` + `typescript` as devDeps only.

**Out-of-scope**

- Persistent TaskStore (the SDK provides `InMemoryTaskStore`; this port doesn't); push notifications (`pushNotifications: false` in capabilities); production-grade auth.

## 4. User Stories

1. *As a Concierge service, I want to discover a Vendor's capabilities at runtime so that I don't hard-code anything beyond the base URL.*
   - Given the Vendor exposes `/.well-known/agent-card.json`, when the Concierge calls `fetchAgentCard(baseUrl)`, it returns an `AgentCard` listing `inventory_check`.

2. *As a Concierge service, I want a structured `data` part in the response so that I can route the result programmatically.*
   - Given a Vendor processes an `inventory_check`, when the SSE stream emits the final `artifact-update`, the artifact contains both a human-readable `text` part and a `data` part with `{ productId, inStock, leadTimeDays }`.

3. *As a Vendor, I want every task to terminate with a single `status-update` whose state is `completed` so that clients can deterministically stop reading the SSE stream.*
   - Given a successful `inventory_check`, when the executor finishes, the stream's last event is `{ kind: "status-update", taskId, status: { state: "completed" } }`.

4. *As a developer, I want to read every byte of the implementation so that nothing depends on opaque SDK behaviour.*
   - Given `tsc --noEmit` strict passes, when the reader inspects the repo, no runtime dependency appears in `package.json#dependencies`.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — Concierge → Vendor via JSON-RPC + SSE.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| Agent Card (§11.3) | `buildAgentCard()` in `vendor.ts` |
| Task lifecycle (§11.4) | In-memory map keyed by `taskId` (returned via SSE) |
| Message + Parts (§11.5) | `TextPart`, `DataPart` in `types.ts` |
| Artifact (§11.5) | `Artifact` in `types.ts`; emitted via `artifact-update` event |
| JSON-RPC transport (§11.6) | `POST /a2a` body parser in `vendor.ts` |
| SSE streaming (§11.6) | `readSseEvents()` async generator in `concierge.ts` |
| Skill discovery (§11.7) | `GET /.well-known/agent-card.json` |

## 7. Summary

This project is a **dependency-free reference port** of A2A v1.0. The manuscript shows the same protocol shape using `@a2a-js/sdk` + Express for educational compactness; both implementations expose identical wire shapes. Use whichever path you prefer in production — the protocol contract is the load-bearing thing, not the SDK choice. Ch12's MCP project is the complementary protocol for agent-to-tool; Ch10's team archetypes describe the *topologies* this protocol carries; Ch15's `compliance-proxy` wraps the message flow with policy enforcement.

## 8. References

- Manuscript: Ch11 §11.3 (Agent Card), §11.5 (Parts), §11.6 (transport), §11.7 (discovery), §11.8 (this hands-on).
- Code: `src/vendor.ts`, `src/concierge.ts`, `src/types.ts`, `src/llm.ts`, `src/test.ts`.
- External: A2A v1.0 spec; `@a2a-js/sdk` (alternative, SDK-based path the manuscript snippet uses).
- Cross-chapter: Ch12 (MCP), Ch10 (topologies), Ch15 (governance proxy), Ch16 §16.7.4 (hybrid orchestrator consuming A2A).
