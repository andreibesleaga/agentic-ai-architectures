// LLM abstraction. The orchestrator depends on the interface (`LlmClient`),
// not on Anthropic directly — so the test file injects a deterministic stub
// and `main.ts` injects the real Anthropic client.
//
// The offline fallback (no ANTHROPIC_API_KEY) returns a scripted two-turn
// trace: first turn = `tool_use` for read_text_file, second turn = a text
// summary built from the tool result. This keeps `bun start` and `bun test`
// fully functional without credentials — same discipline as ch12 llm.ts.

import Anthropic from "@anthropic-ai/sdk";

export type LlmContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | {
      type: "tool_result";
      tool_use_id: string;
      content: string;
      is_error?: boolean;
    }
  | {
      type: "image";
      source: {
        type: "base64";
        media_type: "image/png" | "image/jpeg" | "image/gif" | "image/webp";
        data: string;
      };
    };

export interface LlmMessage {
  role: "user" | "assistant";
  content: LlmContentBlock[];
}

export interface LlmTool {
  name: string;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface LlmCallArgs {
  model: string;
  system: string;
  messages: LlmMessage[];
  tools: LlmTool[];
  maxTokens: number;
}

export interface LlmCallResult {
  content: LlmContentBlock[];
  stopReason: "end_turn" | "tool_use" | "max_tokens" | "stop_sequence" | string;
  usage: { input_tokens: number; output_tokens: number };
}

export interface LlmClient {
  call(args: LlmCallArgs): Promise<LlmCallResult>;
}

// ────────────────────────────────────────────────────────────────────────────
// Real client — Anthropic SDK
// ────────────────────────────────────────────────────────────────────────────

export function createAnthropicClient(apiKey: string): LlmClient {
  const client = new Anthropic({ apiKey });
  return {
    async call({ model, system, messages, tools, maxTokens }) {
      const response = await client.messages.create({
        model,
        max_tokens: maxTokens,
        system,
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.input_schema,
        })),
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content as Anthropic.Messages.ContentBlockParam[],
        })),
      });
      return {
        content: response.content as LlmContentBlock[],
        stopReason: response.stop_reason ?? "end_turn",
        usage: {
          input_tokens: response.usage.input_tokens,
          output_tokens: response.usage.output_tokens,
        },
      };
    },
  };
}

// ────────────────────────────────────────────────────────────────────────────
// Offline client — deterministic two-turn scripted trace
// ────────────────────────────────────────────────────────────────────────────
//
// Turn 1 (no tool_result yet in history) → emit a `tool_use` for read_text_file
// targeting whatever path the user named (defaults to notes.md).
// Turn 2 (tool_result present)           → emit a `text` block that quotes the
// tool result. This exercises the orchestrator's full loop (tool dispatch →
// follow-up call → final answer) without an API key.

const PATH_HINT = /[A-Za-z0-9_./-]+\.(md|txt|json|ya?ml|csv|log|ts|js|py)/;

function extractUserText(messages: LlmMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role !== "user") continue;
    const texts = m.content.filter(
      (b): b is { type: "text"; text: string } => b.type === "text",
    );
    if (texts.length > 0) return texts.map((t) => t.text).join(" ");
  }
  return "";
}

function lastMessage(messages: LlmMessage[]): LlmMessage | undefined {
  return messages[messages.length - 1];
}

function hasToolResult(message: LlmMessage | undefined): boolean {
  if (!message) return false;
  return message.content.some((b) => b.type === "tool_result");
}

export function createOfflineClient(): LlmClient {
  let toolUseCounter = 0;

  return {
    async call({ messages }) {
      const last = lastMessage(messages);
      const userText = extractUserText(messages);

      if (hasToolResult(last)) {
        const toolResults = (last?.content ?? []).filter(
          (b): b is { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean } =>
            b.type === "tool_result",
        );
        const observation = toolResults.map((r) => r.content).join("\n").trim();
        const reply =
          observation.length > 0
            ? `[offline mode] You asked: "${userText}". The file contains:\n${observation}`
            : `[offline mode] You asked: "${userText}". No file content was returned.`;
        return {
          content: [{ type: "text", text: reply }],
          stopReason: "end_turn",
          usage: { input_tokens: 32, output_tokens: 48 },
        };
      }

      const hinted = userText.match(PATH_HINT)?.[0];
      const path = hinted ?? "notes.md";
      toolUseCounter += 1;
      return {
        content: [
          {
            type: "tool_use",
            id: `offline-tool-${toolUseCounter}`,
            name: "read_text_file",
            input: { path },
          },
        ],
        stopReason: "tool_use",
        usage: { input_tokens: 32, output_tokens: 16 },
      };
    },
  };
}

// ────────────────────────────────────────────────────────────────────────────
// Factory used by main.ts
// ────────────────────────────────────────────────────────────────────────────

export function defaultLlmClient(): LlmClient {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (apiKey && apiKey.length > 0) return createAnthropicClient(apiKey);
  return createOfflineClient();
}

export const DEFAULT_MODEL = process.env.ANTHROPIC_MODEL ?? "claude-haiku-4-5";
