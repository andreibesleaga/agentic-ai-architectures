// MCP filesystem client. Spawns @modelcontextprotocol/server-filesystem over
// stdio with `agentHome` as the only allowed directory — the §13.10 sandbox
// boundary. The server itself enforces path containment (no `..` escapes).

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { isAbsolute, resolve } from "node:path";

export interface FsClient {
  readTextFile(path: string): Promise<string>;
  listDirectory(path: string): Promise<string>;
  close(): Promise<void>;
}

export async function createFsClient(agentHome: string): Promise<FsClient> {
  const absHome = resolve(agentHome);

  // `bunx` resolves the npm bin and runs it on Bun. The server reads the
  // allowed roots from positional argv.
  const transport = new StdioClientTransport({
    command: "bunx",
    args: ["@modelcontextprotocol/server-filesystem", absHome],
    stderr: "pipe",
  });

  const client = new Client({
    name: "ch13-personal-agent",
    version: "0.1.0",
  });

  await client.connect(transport);

  // The MCP filesystem server resolves relative paths against the process'
  // CWD, not the allowed root — and then rejects anything outside the root.
  // For the agent's UX we want "notes.md" to mean "<AGENT_HOME>/notes.md",
  // so we anchor every relative path here. Absolute paths pass through and
  // are still subject to the server's sandbox check.
  const anchor = (path: string): string =>
    isAbsolute(path) ? path : resolve(absHome, path);

  const extractText = (result: unknown): string => {
    const r = result as { content?: Array<{ type: string; text?: string }>; isError?: boolean };
    const content = Array.isArray(r.content) ? r.content : [];
    const text = content
      .filter((p) => p.type === "text")
      .map((p) => p.text ?? "")
      .join("\n");
    if (r.isError) throw new Error(text || "MCP filesystem error");
    return text;
  };

  return {
    async readTextFile(path: string): Promise<string> {
      const result = await client.callTool({
        name: "read_text_file",
        arguments: { path: anchor(path) },
      });
      return extractText(result);
    },
    async listDirectory(path: string): Promise<string> {
      const result = await client.callTool({
        name: "list_directory",
        arguments: { path: anchor(path) },
      });
      return extractText(result);
    },
    async close(): Promise<void> {
      await client.close();
    },
  };
}
