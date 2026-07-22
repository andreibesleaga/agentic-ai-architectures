/**
 * OpenRouter provider configuration for Vercel AI SDK.
 * Uses the free model router by default.
 */
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModelV4 } from "@ai-sdk/provider";

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) {
  console.warn("[llm] OPENROUTER_API_KEY not set — LLM calls will fail");
}

export const openrouter = createOpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: apiKey ?? "",
  headers: {
    "HTTP-Referer": "https://github.com/agentic-ai-manuscript",
    "X-Title": "Customer Support Resolution System",
  },
});

/** Free model for triage and lightweight tasks */
export const freeModel: LanguageModelV4 = openrouter("openrouter/auto");

/** Explicit model override if needed */
export function getModel(modelId?: string): LanguageModelV4 {
  return openrouter(modelId ?? "openrouter/auto");
}
