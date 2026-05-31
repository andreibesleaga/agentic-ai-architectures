/**
 * Ch16 §16.7 — minimal MCP client.
 *
 * The manuscript writes `ctx.mcp.callTool(tool, args)`. We keep that exact
 * surface and back it with the official `@modelcontextprotocol/sdk` over the
 * Streamable-HTTP transport.
 *
 * Each `callTool` opens a fresh client + transport pair. This is intentional:
 * the server runs stateless (no session-id) so cross-call client state is
 * neither possible nor desirable — one handshake per tool call keeps the
 * code simple and the test surface deterministic.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export interface IMcpClient {
  callTool(name: string, args: Record<string, unknown>): Promise<unknown>;
  close(): Promise<void>;
}

export class HttpMcpClient implements IMcpClient {
  constructor(private readonly endpoint: string) {}

  async callTool(
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const transport = new StreamableHTTPClientTransport(new URL(this.endpoint));
    const client = new Client(
      { name: "hybrid-agent", version: "0.1.0" },
      { capabilities: {} },
    );
    try {
      await client.connect(transport);
      return await client.callTool({ name, arguments: args });
    } finally {
      await client.close().catch(() => undefined);
    }
  }

  async close(): Promise<void> {
    // no persistent state to clean up
  }
}
