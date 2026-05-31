// Tiny demo MCP client. Spawns the server, lists its tools, calls one, prints
// the result. Useful for verifying the server works end-to-end without needing
// Claude Desktop / Cursor / any other host.

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

async function main(): Promise<void> {
  const customerId = process.argv[2] ?? "CUST-12345";

  const here = dirname(fileURLToPath(import.meta.url));
  const serverPath = resolve(here, "server.ts");

  const transport = new StdioClientTransport({
    command: "bun",
    args: [serverPath],
  });
  const client = new Client({ name: "telemetry-demo-client", version: "0.1.0" });

  await client.connect(transport);

  const tools = await client.listTools();
  console.log("\nDiscovered tools:");
  for (const tool of tools.tools) {
    console.log(`  • ${tool.name} — ${tool.description ?? "(no description)"}`);
    console.log(`    inputSchema: ${JSON.stringify(tool.inputSchema)}`);
  }

  console.log(`\nCalling fetch_customer_telemetry({ customerId: "${customerId}", includeBilling: true })…`);
  const result = await client.callTool({
    name: "fetch_customer_telemetry",
    arguments: { customerId, includeBilling: true },
  });

  console.log(`\nisError: ${result.isError === true}`);
  const content = Array.isArray(result.content) ? result.content : [];
  for (const part of content) {
    if (part.type === "text") console.log(`---\n${part.text}`);
  }

  await client.close();
}

main().catch((err) => {
  console.error("Client failed:", err);
  process.exit(1);
});
