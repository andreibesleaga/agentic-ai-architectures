/**
 * Fault-injection stub for the model client seam (`ChatClient` in src/loop.ts).
 *
 * The stub follows a schedule, one entry per model call: "ok" or a fault name.
 * When the schedule is used up, every further call is "ok". No clock, no
 * network, no API key. The only randomness is the seeded generator below, which
 * is the same in all three companion repositories.
 */

import Anthropic from "@anthropic-ai/sdk";
import type { ChatClient } from "../../src/loop.ts";

export const FAULTS = [
  "call_error",
  "timeout",
  "rate_limit",
  "truncated",
  "invalid_json",
  "wrong_shape",
  "empty",
  "noisy",
] as const;

export type Fault = (typeof FAULTS)[number];
export type Entry = "ok" | Fault;

/** The text of a normal reply. */
export const OK_TEXT = "Offline answer: the report is ready and cites two sources.";

type Reply = {
  id: string;
  type: "message";
  role: "assistant";
  content: unknown[];
  model: string;
  stop_reason: string;
  stop_sequence: null;
  usage: { input_tokens: number; output_tokens: number };
};

function reply(content: unknown[], stopReason = "end_turn"): Reply {
  return {
    id: "msg_fault_stub",
    type: "message",
    role: "assistant",
    content,
    model: "claude-sonnet-4-6",
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 5 },
  };
}

function text(t: string, stopReason = "end_turn"): Reply {
  return reply([{ type: "text", text: t }], stopReason);
}

/** Build the reply or error for one entry. Errors are thrown, replies returned. */
function respond(entry: Entry): Reply {
  switch (entry) {
    case "ok":
      return text(OK_TEXT);
    case "call_error":
      throw new Anthropic.APIConnectionError({ message: "injected: provider error" });
    case "timeout":
      throw new Anthropic.APIConnectionTimeoutError({ message: "injected: timed out" });
    case "rate_limit":
      throw Anthropic.APIError.generate(
        429,
        { type: "error", error: { type: "rate_limit_error", message: "injected: rate limited" } },
        "429 injected: rate limited",
        new Headers({ "retry-after": "1" }),
      );
    case "truncated":
      return text(OK_TEXT.slice(0, Math.floor(OK_TEXT.length / 2)), "max_tokens");
    case "invalid_json":
      // A prose reply has no JSON to break, so this is a reply with no usable content block.
      return reply([]);
    case "wrong_shape":
      // A tool call whose input has the wrong type: query is a number, not a string.
      return reply(
        [{ type: "tool_use", id: "tu_fault", name: "web_search", input: { query: 123 } }],
        "tool_use",
      );
    case "empty":
      return text("");
    case "noisy":
      return text(`Sure, here is the result:\n\`\`\`\n${OK_TEXT}\n\`\`\`\nHope that helps.`);
  }
}

export interface FaultyClient extends ChatClient {
  /** Entries served so far, one per model call, in order. */
  readonly served: Entry[];
}

export function faultyClient(schedule: readonly Entry[]): FaultyClient {
  const served: Entry[] = [];
  return {
    served,
    messages: {
      async create() {
        const entry = schedule[served.length] ?? "ok";
        served.push(entry);
        return respond(entry) as unknown as Anthropic.Messages.Message;
      },
    },
  };
}

/**
 * Seeded schedule, identical in every language:
 * state = seed; each step state = (1103515245 * state + 12345) mod 2^31;
 * u = state / 2^31; entry = "ok" if u >= rate, else faults[state mod faults.length].
 */
export function seededSchedule(
  seed: number,
  length: number,
  rate: number,
  faults: readonly Fault[] = FAULTS,
): Entry[] {
  const M = 2n ** 31n;
  let state = BigInt(seed);
  const out: Entry[] = [];
  for (let i = 0; i < length; i++) {
    state = (1103515245n * state + 12345n) % M;
    const u = Number(state) / 2 ** 31;
    out.push(u >= rate ? "ok" : faults[Number(state % BigInt(faults.length))]!);
  }
  return out;
}
