/**
 * MCP Client Gateway — connects to the MCP server and invokes tools.
 *
 * Lifecycle: the client is a lazily-created, process-wide singleton that
 * spawns the MCP server as a stdio child process. To avoid leaking that child
 * process, `closeMcpClient()` is wired to the host process shutdown signals
 * the first time a client is created (see `registerShutdownHook`).
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

let clientPromise: Promise<Client> | null = null;
let shutdownHookRegistered = false;

/**
 * Resolve the MCP server entrypoint. Override with MCP_SERVER_PATH (absolute or
 * relative to CWD) for non-default deployments; otherwise fall back to the
 * infrastructure package's built server next to this gateway in the workspace.
 */
function resolveServerPath(): string {
  const override = process.env.MCP_SERVER_PATH;
  if (override) return resolve(override);
  return resolve(__dirname, "../../../infrastructure/dist/mcp-server/server.js");
}

/** Register process shutdown handlers exactly once so the child is reaped. */
function registerShutdownHook(): void {
  if (shutdownHookRegistered) return;
  shutdownHookRegistered = true;
  const cleanup = () => {
    void closeMcpClient();
  };
  process.once("beforeExit", cleanup);
  process.once("SIGINT", cleanup);
  process.once("SIGTERM", cleanup);
}

export async function getMcpClient(): Promise<Client> {
  if (!clientPromise) {
    registerShutdownHook();
    clientPromise = initClient().catch((err) => {
      clientPromise = null; // Allow retry on failure
      throw err;
    });
  }
  return clientPromise;
}

async function initClient(): Promise<Client> {
  // Build env for the subprocess, filtering out undefined values
  const childEnv: Record<string, string> = {};
  for (const [key, val] of Object.entries(process.env)) {
    if (val !== undefined) childEnv[key] = val;
  }

  const serverPath = resolveServerPath();

  const transport = new StdioClientTransport({
    command: "node",
    args: [serverPath],
    env: childEnv,
  });

  const client = new Client({ name: "customer-support-client", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

export async function callMcpTool<T = unknown>(
  toolName: string,
  args: Record<string, unknown>
): Promise<T> {
  const mcp = await getMcpClient();
  const result = await mcp.callTool({ name: toolName, arguments: args });

  const content = result.content as Array<{ type: string; text?: string }>;
  const textContent = content.find(
    (c): c is { type: "text"; text: string } => c.type === "text"
  );
  if (!textContent) throw new Error(`MCP tool ${toolName} returned no text content`);

  return JSON.parse(textContent.text) as T;
}

export async function closeMcpClient(): Promise<void> {
  if (clientPromise) {
    const client = await clientPromise.catch(() => null);
    clientPromise = null;
    if (client) await client.close();
  }
}
