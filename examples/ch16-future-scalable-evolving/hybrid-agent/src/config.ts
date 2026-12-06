/**
 * Ch16 §16.7 — runtime configuration.
 *
 * Hard caps come from PRD §16.7.1 acceptance (c). Defaults are tuned for an
 * educational demo; tests override via the `ctx` arg into `runHybridAgent`.
 */

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

export const MODEL = process.env.OPENROUTER_MODEL ?? "~google/gemini-flash-latest";

export const TOKEN_BUDGET = Math.max(
  1,
  parseInt(process.env.TOKEN_BUDGET ?? "20000", 10) || 20000,
);

export const MAX_ITER = Math.max(
  1,
  parseInt(process.env.MAX_ITER ?? "5", 10) || 5,
);

export const MCP_ENDPOINT = process.env.MCP_ENDPOINT ?? "http://localhost:8080";

export const USE_K8S_SANDBOX = process.env.K8S_SANDBOX === "1";

export const REFLECTIONS_PATH =
  process.env.REFLECTIONS_PATH ?? "./reflections.jsonl";

export function getApiKey(): string {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    throw new Error(
      "OPENROUTER_API_KEY is not set. Copy .env.example to .env and fill it in.",
    );
  }
  return key;
}
