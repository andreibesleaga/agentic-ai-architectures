# Chapter 12 — Model Context Protocol (MCP)

Notes for Chapter 12 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

MCP is the standard for letting an agent talk to its tools and data. This folder is the simplest deployable MCP server using the official SDK so every primitive in the chapter (tools, resources, prompts, capability negotiation, structured errors) is visible.

## Examples

| Project | What it shows |
| ------- | ------------- |
| [`enterprise-telemetry/`](./enterprise-telemetry/) | §12.9 — single-file MCP server exposing one tool (`fetch_customer_telemetry`) with a Zod-validated input schema |

## enterprise-telemetry

Single TS file using `@modelcontextprotocol/sdk`. Returns structured content with an optional LLM-generated summary; uses the `isError: true` convention for in-band errors. Stdio transport for local use; the example folder's README points at the Streamable HTTP swap for remote production.

Runtime is **Bun** — runs TypeScript natively, no `tsc` build step, testing via `bun test`.

```bash
cd enterprise-telemetry
bun install
cp .env.example .env                # OPENROUTER_API_KEY optional
bun test                            # strict typecheck + acceptance suite
```

Manual two-terminal demo:

```bash
bun run server                      # Terminal 1
bun run client CUST-12345           # Terminal 2
```
