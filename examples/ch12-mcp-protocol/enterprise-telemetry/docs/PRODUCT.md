# Enterprise Telemetry MCP Server — Product Design

> Companion document for **Chapter 12 §12.9** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

## 1. Summary

A minimal Model Context Protocol (MCP) server exposing one Zod-validated tool — `fetch_customer_telemetry` — over the stdio transport, using the official `@modelcontextprotocol/sdk`. The server lets a generic MCP host (Claude Desktop, Cursor, a custom orchestrator) discover the tool, call it with a validated customer ID, and receive structured telemetry as content. Runtime is Bun for native TypeScript loading; the companion `client.ts` proves the round-trip without needing an external MCP host.

## 2. PRD — Product Requirements

- **Audience.** Any team that wants to make a small structured backend visible to any MCP-compliant LLM host.
- **Problem.** Each LLM host historically wires tools differently; MCP standardises tool discovery + schema + invocation so one server works across every compliant client.
- **Goals.** (a) one tool with a Zod-derived input schema; (b) structured-content output (text + JSON); (c) stderr-only diagnostics so stdio stays clean for JSON-RPC; (d) errors returned in-band as `isError: true`; (e) a tiny client demo that spawns the server and exercises the tool.
- **Non-goals.** Multiple tools; resources / prompts (the other two MCP primitives); HTTP transport (deferred to a follow-on example); authentication.
- **Acceptance criteria (Ch12 §12.9 acceptance criteria).** (a) tool registered with a Zod-validated input schema; (b₁) invalid input returns `isError`, never thrown; (b₂) happy path returns structured content with the requested customer; (c) stdout reserved for JSON-RPC, diagnostics on stderr; (d) strict TypeScript + latest stable MCP SDK (v1.29+).

## 3. SPEC — Functional & Non-Functional

**Functional**

- `McpServer({ name, version }, { instructions })` declares the server.
- `server.registerTool("fetch_customer_telemetry", { description, inputSchema }, handler)` — inputSchema is a **ZodRawShape**, not a `z.object()` wrapper.
- `StdioServerTransport` binds the server to stdin/stdout.
- Handler returns `{ content: [...] }` on success, `{ isError: true, content: [...] }` on validation failure.
- Diagnostic logging via `console.error()` only.

**Non-functional**

- Strict TypeScript (`tsconfig.json#strict: true`); Bundler module resolution; `types: ["bun"]`.
- Tests via `bun test` (5/5 pass); the test file spawns `bun src/server.ts` as a subprocess, so `bun` must be on `PATH`.
- Optional `OPENROUTER_API_KEY` enables a live-LLM summarisation step; without it the server falls back to a deterministic template.

**Out-of-scope**

- HTTP / SSE transport, multiple tools, resources/prompts, OAuth, rate-limiting.

## 4. User Stories

1. *As an LLM host, I want to discover this server's tools at runtime so that I don't hard-code anything.*
   - Given the host connects via stdio, when it issues `tools/list`, it receives one tool `fetch_customer_telemetry` with an `inputSchema` advertising `customerId: string (minLength: 5)` and `includeBilling: boolean?`.

2. *As an LLM host, I want input validation enforced server-side so that malformed model output produces a typed error rather than a side-effect.*
   - Given `customerId = "X"` (length < 5), when `tools/call` runs, the server returns `{ isError: true, content: [{ type: "text", text: "Error: ..." }] }`. No backend call is made.

   - Given a valid `customerId` and `includeBilling: true`, when the call succeeds, the response contains two `text` parts (one containing a natural-language summary and the other containing the JSON-stringified data).

4. *As an operator, I want stdout reserved for JSON-RPC so that diagnostic logs don't corrupt the protocol stream.*
   - Given any `console.error("[telemetry] ...")` call, when stdout is captured, the diagnostic does **not** appear there — only on stderr.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — tools/list + tools/call.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| MCP capability negotiation (§12.4) | `new McpServer({name, version}, {instructions})` |
| Tool registration (§12.5) | `server.registerTool(name, {description, inputSchema}, handler)` |
| Zod-derived JSON Schema (§12.5) | `inputSchema: { customerId: z.string().min(5), … }` |
| Structured content (§12.6) | `return { content: [{ type:"text", … }, { type:"text", … }] }` |
| In-band errors (§12.6) | `return { isError: true, content: [...] }` |
| Stdio transport hygiene (§12.7) | `console.error` only; stdout reserved for JSON-RPC |
| Host config (§12.8) | `mcp.json` excerpt in the chapter pointing at `node dist/server.js` |

## 7. Summary

This is the smallest viable MCP server: one tool, one transport, one acceptance test per primitive. The pedagogical point is the **discoverable contract** — any MCP host learns this tool's schema at runtime and binds the LLM to it without code changes. Ch13's `agent-home` consumes MCP servers from the *client* side (filesystem MCP); Ch16's `hybrid-agent` runs an MCP server inside Kubernetes for edge-local data; Ch15's `compliance-proxy` is the policy-aware wrapper around MCP traffic.

## 8. References

- Manuscript: Ch12 §12.4 (negotiation), §12.5 (tools), §12.6 (content/errors), §12.7 (transport), §12.9 (this hands-on).
- Code: `src/server.ts`, `src/client.ts`, `src/llm.ts`, `src/server.test.ts`.
- External: MCP specification; `@modelcontextprotocol/sdk` (^1.29).
- Cross-chapter: Ch13 (MCP client), Ch15 (proxy), Ch16 §16.7.7 (edge MCP server).
