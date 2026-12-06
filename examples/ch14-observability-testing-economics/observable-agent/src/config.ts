/**
 * Ch14 §14.9 — hard guardrails and model trio.
 *
 * The numeric constants come straight from the manuscript PRD (§14.9.1).
 * Model ids default to OpenRouter free-tier-friendly choices but are
 * overridable via env so a reader can swap them without editing source.
 */

export const MAX_TOKENS = 50_000;
export const MAX_ITERATIONS = 8;
export const MAX_WALL_CLOCK_MS = 30_000;
export const DEGRADE_AT = 0.75;

/**
 * OpenAI-compatible base URL (path includes `/api/v1`).
 * The OpenAI SDK appends `/chat/completions` etc. — hits OpenRouter's
 * OpenAI-shaped surface.
 */
export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

/**
 * Anthropic-compatible base URL — note the missing `/v1`.
 * The Anthropic SDK appends its own `/v1/messages`, so we point at
 * `/api` and the SDK fills in the rest, hitting OpenRouter's
 * `/api/v1/messages` endpoint.
 */
export const OPENROUTER_ANTHROPIC_BASE_URL = "https://openrouter.ai/api";

export const PRIMARY_MODEL =
  process.env.OPENROUTER_MODEL_PRIMARY ?? "~google/gemini-flash-latest";
export const SMALL_MODEL =
  process.env.OPENROUTER_MODEL_SMALL ?? "~anthropic/claude-haiku-latest";
export const VERIFIER_MODEL =
  process.env.OPENROUTER_MODEL_VERIFIER ?? "~openai/gpt-mini-latest";

export function getApiKey(): string {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    throw new Error(
      "OPENROUTER_API_KEY is not set. Export it or copy .env.example to .env and fill it in.",
    );
  }
  return key;
}
