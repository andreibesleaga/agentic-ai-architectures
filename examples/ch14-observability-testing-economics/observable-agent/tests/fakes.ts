/**
 * Test doubles for the agent's OpenAI / Anthropic clients.
 *
 * The agent and verifier accept narrow client interfaces via opts so we can
 * hand-inject these without resorting to module mocking.
 */
import type { AgentClient } from "../src/agent.ts";
import type { VerifierClient } from "../src/verifier.ts";

export interface FakeChatCall {
  iteration: number;
  model: string;
  messageCount: number;
}

export interface FakeChatResponse {
  content: string;
  prompt_tokens: number;
  completion_tokens: number;
  /** Simulate latency for the wall-clock guard test. */
  delayMs?: number;
}

/**
 * Build an AgentClient whose `chat.completions.create` returns the
 * caller-supplied responses, in order. Captures every call's model + iteration
 * for later assertions.
 */
export function makeFakeAgentClient(responses: FakeChatResponse[]): {
  client: AgentClient;
  calls: FakeChatCall[];
} {
  const calls: FakeChatCall[] = [];
  let index = 0;
  const client: AgentClient = {
    chat: {
      completions: {
        create: async (params) => {
          const call = {
            iteration: index,
            model: params.model,
            messageCount: params.messages.length,
          };
          calls.push(call);
          const r = responses[index] ??
            responses[responses.length - 1] ?? {
              content: "noop",
              prompt_tokens: 0,
              completion_tokens: 0,
            };
          index++;
          if (r.delayMs) await new Promise((res) => setTimeout(res, r.delayMs));
          return {
            choices: [
              { message: { role: "assistant" as const, content: r.content } },
            ],
            usage: {
              prompt_tokens: r.prompt_tokens,
              completion_tokens: r.completion_tokens,
            },
          };
        },
      },
    },
  };
  return { client, calls };
}

/**
 * Build a VerifierClient whose `messages.create` returns a single text block.
 */
export function makeFakeVerifierClient(reply: string): VerifierClient {
  // The structural shape we use is `client.messages.create(...)` returning
  // `{ content: [{ type: "text", text }] }`. The full Anthropic Message type
  // has more fields; we only need this slice.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const client = {
    messages: {
      create: async () => ({
        id: "msg_test",
        type: "message",
        role: "assistant",
        model: "openai/gpt-4o-mini",
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 0, output_tokens: 0 },
        content: [{ type: "text", text: reply, citations: null }],
      }),
    },
  } as any;
  return client as VerifierClient;
}
