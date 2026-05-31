// Shared types for the orchestrator and channel adapters. Kept dependency-free
// so the test file can import them without spinning up an LLM or an MCP client.

export type Channel = "telegram" | "cli";

export interface ChannelMessage {
  fromId: string;
  channel: Channel;
  sessionId: string;
  text: string;
  imageBase64?: string;
  imageMime?: "image/png" | "image/jpeg" | "image/gif" | "image/webp";
  reply: (text: string) => Promise<void>;
}

export interface Span {
  name: string;
  attrs: Record<string, unknown>;
  ms: number;
}

export type AgentResult =
  | { ok: true; output: string; trace: Span[] }
  | {
      ok: false;
      reason:
        | "pairing_required"
        | "budget_exceeded"
        | "tool_error"
        | "llm_error";
      detail?: string;
      trace: Span[];
    };
