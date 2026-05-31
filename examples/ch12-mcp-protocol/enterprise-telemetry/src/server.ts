#!/usr/bin/env bun
// MCP server for Ch12 §12.9 — exposes a single tool, `fetch_customer_telemetry`.
// Matches the manuscript snippet (§12.9.4) with one small correction: the SDK's
// `inputSchema` accepts a ZodRawShape (the raw `{ key: ZodType }` map), not a
// `z.object()` wrapper. The behaviour is identical; the type is just unwrapped.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { summarizeTelemetry, type TelemetryFacts } from "./llm.ts";

// 1. The server announces itself; the metadata becomes part of capability negotiation.
const server = new McpServer(
  { name: "enterprise-telemetry-server", version: "1.0.0" },
  { instructions: "Always validate the customerId before invoking downstream tools." },
);

// 2. Mock backend; replace with a real SQL / API call in production.
async function fetchCustomerFromDatabase(
  customerId: string,
  includeBilling: boolean,
): Promise<TelemetryFacts> {
  return {
    customerId,
    plan: "Enterprise",
    activeSeats: 142,
    lastSeenAt: new Date().toISOString(),
    ...(includeBilling ? { billing: { mrr: 9_800, currency: "USD" } } : {}),
  };
}

// 3. The tool. Zod gives us runtime validation + a JSON Schema the host advertises to the LLM.
server.registerTool(
  "fetch_customer_telemetry",
  {
    description: "Retrieve real-time telemetry and (optionally) billing for a Customer ID.",
    inputSchema: {
      customerId: z.string().min(5),
      includeBilling: z.boolean().optional(),
    },
  },
  async ({ customerId, includeBilling }) => {
    // 3a. Diagnostic logging goes to stderr (NEVER console.log on stdio transport).
    console.error(`[telemetry] fetch start customerId=${customerId}`);
    try {
      const data = await fetchCustomerFromDatabase(customerId, includeBilling ?? false);
      const summary = await summarizeTelemetry(data);
      // 3b. Structured content goes back to the LLM. For very large payloads,
      //     swap an inline content part for a resource_link the agent reads on demand.
      return {
        content: [
          { type: "text" as const, text: summary },
          { type: "text" as const, text: JSON.stringify(data, null, 2) },
        ],
      };
    } catch (err) {
      // 3c. Errors are returned in-band so the LLM can read them and self-correct.
      const message = err instanceof Error ? err.message : String(err);
      return {
        isError: true,
        content: [{ type: "text" as const, text: `Error: ${message}` }],
      };
    }
  },
);

// 4. Transport. Stdio for local; swap to StreamableHTTPServerTransport for remote.
async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("MCP telemetry server connected over stdio.");
}

const shutdown = async (): Promise<void> => {
  try {
    await server.close();
  } finally {
    process.exit(0);
  }
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
