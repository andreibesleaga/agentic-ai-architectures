/**
 * The LLM seam (ch10 §10.x runnable) — the single boundary between the
 * archetypes and the model. Keeping it this thin is what makes offline
 * determinism trivial: `MockLlm` is a plain ordered queue of canned strings.
 *
 * Structured outputs are JSON-in-text, parsed with zod `safeParse` at the
 * boundary (see `agent.ts`), NOT native tool-calling — one less API surface,
 * and the mock stays a string queue.
 */
import OpenAI from "openai";

export interface LlmRequest {
  system: string;
  user: string;
  model?: string;
  json?: boolean;
}

export interface Usage {
  promptTokens: number;
  completionTokens: number;
}

export interface LlmResponse {
  text: string;
  usage: Usage;
}

export interface Llm {
  complete(req: LlmRequest): Promise<LlmResponse>;
  readonly live: boolean;
}

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * The address the client talks to: `OPENROUTER_BASE_URL` when set, else OpenRouter.
 * The API key goes with every request, so only https is accepted, or plain http
 * to this machine (a local model server such as Ollama).
 */
export function openRouterBaseUrl(): string {
  const url = process.env.OPENROUTER_BASE_URL ?? OPENROUTER_BASE_URL;
  const { protocol, hostname } = new URL(url);
  if (protocol === "https:" || (protocol === "http:" && LOOPBACK_HOSTS.has(hostname))) {
    return url;
  }
  throw new Error("OPENROUTER_BASE_URL must use https, or http to localhost only");
}

/** Model tiers — all overridable via env, defaulting to OpenRouter's rolling aliases. */
export const MODEL = process.env.OPENROUTER_MODEL ?? "~google/gemini-flash-latest";
export const MODEL_SMALL =
  process.env.OPENROUTER_MODEL_SMALL ?? "~anthropic/claude-haiku-latest";
export const MODEL_FRONTIER =
  process.env.OPENROUTER_MODEL_FRONTIER ?? "~google/gemini-pro-latest";

/** Deterministic token estimate for the mock: ~4 characters per token. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/** Live LLM: the `openai` SDK pointed at OpenRouter's OpenAI-compatible API. */
export class OpenRouterLlm implements Llm {
  readonly live = true;
  private readonly client: OpenAI;

  constructor(
    apiKey: string,
    private readonly defaultModel: string = MODEL,
  ) {
    this.client = new OpenAI({ apiKey, baseURL: openRouterBaseUrl() });
  }

  async complete(req: LlmRequest): Promise<LlmResponse> {
    const r = await this.client.chat.completions.create({
      model: req.model ?? this.defaultModel,
      max_tokens: 1024,
      ...(req.json ? { response_format: { type: "json_object" } } : {}),
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.user },
      ],
    });
    return {
      text: r.choices[0]?.message?.content ?? "",
      usage: {
        promptTokens: r.usage?.prompt_tokens ?? 0,
        completionTokens: r.usage?.completion_tokens ?? 0,
      },
    };
  }
}

/**
 * Offline LLM: an ordered script of canned responses. Each `complete()` shifts
 * the next one; if the script runs dry it throws a clear error — a drained
 * script is a test bug, never silent wrong behaviour. The shift happens
 * synchronously, so even `Promise.all` fan-out consumes the queue in the order
 * the calls were created (deterministic parallelism).
 */
export class MockLlm implements Llm {
  readonly live = false;
  private readonly script: string[];

  constructor(script: string[]) {
    this.script = [...script];
  }

  async complete(req: LlmRequest): Promise<LlmResponse> {
    if (this.script.length === 0) {
      throw new Error(
        "MockLlm script drained: no scripted response for the next request. " +
          "The script is out of sync with the code path under test.",
      );
    }
    const text = this.script.shift()!;
    return {
      text,
      usage: {
        promptTokens: estimateTokens(req.system + req.user),
        completionTokens: estimateTokens(text),
      },
    };
  }
}

/**
 * The selection point: a live `OpenRouterLlm` when `OPENROUTER_API_KEY` is set,
 * otherwise a `MockLlm` driven by the caller's script. Every archetype module
 * exports its own script, so an offline run is fully deterministic.
 *
 * Under `bun test` (which sets NODE_ENV=test) the mock always wins unless the
 * run explicitly opts in with RUN_LIVE_TESTS=1 — the same gate `tests/live/`
 * uses. Without that guard a contributor with a key in `.env` would silently
 * turn the deterministic suite into a live, rate-limited, timing-dependent one.
 */
export function makeLlm(script: string[]): Llm {
  const underTest = process.env.NODE_ENV === "test" && process.env.RUN_LIVE_TESTS !== "1";
  const apiKey = underTest ? undefined : process.env.OPENROUTER_API_KEY;
  return apiKey ? new OpenRouterLlm(apiKey) : new MockLlm(script);
}
