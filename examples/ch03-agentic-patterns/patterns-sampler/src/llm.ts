/**
 * The LLM seam (ch03 §1.1) — the ONE interface between every demo and a model.
 *
 * Two implementations sit behind {@link Llm}:
 *   - {@link OpenRouterLlm}: real calls via the `openai` SDK against OpenRouter.
 *   - {@link MockLlm}: a deterministic, ordered script queue — zero randomness,
 *     zero wall-clock — so every demo and every offline test is reproducible.
 *
 * {@link makeLlm} picks between them on `OPENROUTER_API_KEY`. Structured output
 * is JSON-in-text validated with zod `safeParse` at the boundary
 * ({@link parseJson}), NOT native tool-calling: one less API surface, and the
 * mock stays a plain string queue.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Seam:  makeLlm(script) ─OPENROUTER_API_KEY set?─▶ OpenRouterLlm (live=true)
 *                          └─ unset ─▶ MockLlm(script) (live=false, queue)
 * Boundary: model text ─parseJson(schema)─▶ {ok,value} | {ok:false,error}
 *           safeParse at the edge; typed error STRING fed back, never throws.
 */
import OpenAI from "openai";
import type { ZodType } from "zod";

export interface LlmRequest {
  system: string;
  user: string;
  /** Optional per-call model override (used by routing / evaluator-optimizer). */
  model?: string;
  /** When true, request a JSON object response (`response_format`). */
  json?: boolean;
}

export interface LlmResponse {
  text: string;
  usage: { promptTokens: number; completionTokens: number };
}

export interface Llm {
  complete(req: LlmRequest): Promise<LlmResponse>;
  /** true = talking to a real provider; false = deterministic mock. */
  readonly live: boolean;
}

/** Model tiers, from env with sensible OpenRouter defaults (§0). */
export const models = {
  default: process.env.OPENROUTER_MODEL ?? "~google/gemini-flash-latest",
  small: process.env.OPENROUTER_MODEL_SMALL ?? "~anthropic/claude-haiku-latest",
  frontier: process.env.OPENROUTER_MODEL_FRONTIER ?? "~google/gemini-pro-latest",
} as const;

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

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

/** Wraps the `openai` SDK, pointed at OpenRouter. Returns real token usage. */
export class OpenRouterLlm implements Llm {
  readonly live = true;
  private readonly client: OpenAI;

  constructor(apiKey: string = process.env.OPENROUTER_API_KEY ?? "") {
    this.client = new OpenAI({ apiKey, baseURL: openRouterBaseUrl() });
  }

  async complete(req: LlmRequest): Promise<LlmResponse> {
    const r = await this.client.chat.completions.create({
      model: req.model ?? models.default,
      // 4096, not the printed 1024: a reasoning model can spend a small budget on
      // thinking alone and return an empty reply.
      max_tokens: 4096,
      ...(req.json ? { response_format: { type: "json_object" as const } } : {}),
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
 * Deterministic mock: an ordered queue of canned reply strings. Each
 * `complete()` shifts the next reply; a drained queue throws (a test bug is
 * loud, never silent). Usage is estimated as `ceil(chars / 4)` — no randomness,
 * no clock — so token assertions are stable.
 */
export class MockLlm implements Llm {
  readonly live = false;
  private readonly queue: string[];
  private index = 0;

  constructor(script: string[]) {
    this.queue = [...script];
  }

  async complete(req: LlmRequest): Promise<LlmResponse> {
    if (this.index >= this.queue.length) {
      throw new Error(
        `MockLlm script drained after ${this.index} call(s): no canned reply for the next complete(). ` +
          `Extend the demo's script[] to match the run.`,
      );
    }
    const text = this.queue[this.index++]!;
    return {
      text,
      usage: {
        promptTokens: Math.ceil((req.system.length + req.user.length) / 4),
        completionTokens: Math.ceil(text.length / 4),
      },
    };
  }

  /** How many scripted replies remain — handy in tests. */
  get remaining(): number {
    return this.queue.length - this.index;
  }
}

/**
 * Returns {@link OpenRouterLlm} when `OPENROUTER_API_KEY` is set, else a
 * {@link MockLlm} primed with the demo's own script. This one line is what lets
 * the identical demo code run live or fully offline.
 */
export function makeLlm(script: string[]): Llm {
  return process.env.OPENROUTER_API_KEY
    ? new OpenRouterLlm()
    : new MockLlm(script);
}

export type Parsed<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

/** Strip an optional ```json … ``` markdown fence some models add. */
function stripFences(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  return (fenced ? fenced[1]! : text).trim();
}

/**
 * The structured-output boundary (§3.3.2 style): JSON-in-text → `zod.safeParse`.
 * On failure returns a typed error STRING the caller feeds back to the model on
 * the next turn (digital common sense, §3.2.3) — it never throws on bad model
 * output.
 */
export function parseJson<T>(schema: ZodType<T>, text: string): Parsed<T> {
  let raw: unknown;
  try {
    raw = JSON.parse(stripFences(text));
  } catch (e) {
    return { ok: false, error: `invalid JSON: ${(e as Error).message}` };
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const msg = r.error.issues
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("; ");
    return { ok: false, error: `schema mismatch: ${msg}` };
  }
  return { ok: true, value: r.data };
}
