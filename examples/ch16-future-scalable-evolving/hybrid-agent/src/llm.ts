/**
 * Ch16 §16.7.4 — `ctx.llm.propose(goal, prior)`.
 *
 * We ask the OpenRouter model for strict JSON shaped like `PlanSchema`. The
 * orchestrator then runs the response through `PlanSchema.safeParse`; on
 * failure, the loop simply iterates (manuscript: `trace.push({ rejected: "schema" })`).
 */
import OpenAI from "openai";
import { MODEL, OPENROUTER_BASE_URL, getApiKey } from "./config.ts";

export interface PlanProposal {
  /** Tokens consumed by this LLM call, if the provider returned a usage block. */
  tokensUsed: number;
  /** Parsed JSON (unvalidated — orchestrator validates against PlanSchema). */
  candidate: unknown;
}

export interface LlmClient {
  propose(goal: string, prior?: unknown): Promise<PlanProposal>;
}

const SYSTEM_PROMPT = `You are the planner of a small hybrid agent. Reply with a JSON object that matches the schema:
{ "steps": [
    { "kind": "tool", "tool": "<tool name>", "args": { ... } }
  | { "kind": "exec", "command": "<shell command>" }
] }

Rules:
- Return ONLY valid JSON, no prose, no markdown fences.
- "steps" must contain at least one step.
- Use "tool" for typed MCP tool calls. Use "exec" for sandboxed shell commands.
- Do not invent tool names — only call tools listed in the user message.
- If the goal is already satisfied by the trace, return a single trivial step that prints "done".
`;

export class OpenRouterLlm implements LlmClient {
  private readonly client: OpenAI;

  constructor() {
    this.client = new OpenAI({
      apiKey: getApiKey(),
      baseURL: OPENROUTER_BASE_URL,
    });
  }

  async propose(goal: string, prior?: unknown): Promise<PlanProposal> {
    const userContent =
      `Goal: ${goal}\n` +
      (prior ? `Prior trace: ${JSON.stringify(prior)}\n` : "") +
      `Available MCP tools: query_orders({customerId: uuid, limit: int<=50})`;

    const r = await this.client.chat.completions.create({
      model: MODEL,
      max_tokens: 1024,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
    });

    const text = r.choices[0]?.message?.content ?? "{}";
    const tokensUsed =
      (r.usage?.prompt_tokens ?? 0) + (r.usage?.completion_tokens ?? 0);

    let candidate: unknown;
    try {
      candidate = JSON.parse(text);
    } catch {
      candidate = { _parseError: text.slice(0, 200) };
    }

    return { tokensUsed, candidate };
  }
}
