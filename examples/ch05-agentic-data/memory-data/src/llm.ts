// LLM provider seam — the single place `@ai-sdk/openai` / `ai` are imported.
//
// Mirrors the convention used in ch11's `src/llm.ts`: callers depend on a
// small, provider-agnostic function surface instead of importing the Vercel
// AI SDK and `@ai-sdk/openai` directly. Swapping providers (or injecting a
// fake for offline tests) means touching only this file.

import { generateObject as aiGenerateObject, embed as aiEmbed } from 'ai';
import { openai } from '@ai-sdk/openai';
import type { z } from 'zod';

const EMBEDDING_MODEL = 'text-embedding-3-small';
const CHAT_MODEL = 'gpt-4o-mini';

/**
 * Embeds `text` into a vector via the configured embedding model.
 * Used to store/retrieve memories in HybridMemoryVault (ch05 5.4).
 */
export async function embedText(text: string): Promise<number[]> {
  const { embedding } = await aiEmbed({
    model: openai.embedding(EMBEDDING_MODEL),
    value: text,
  });
  return embedding;
}

export interface GeneratedObjectResult<T> {
  object: T;
  usage: { totalTokens?: number };
}

/**
 * Generates a schema-validated structured object from `prompt` (ch05 5.3).
 * `schema` is any Zod schema — the caller owns validation semantics.
 */
export async function generateStructuredObject<T>(
  schema: z.ZodType<T>,
  prompt: string
): Promise<GeneratedObjectResult<T>> {
  const { object, usage } = await aiGenerateObject({
    model: openai(CHAT_MODEL),
    schema,
    prompt,
    // The provider's strict mode rejects a schema with an optional or defaulted
    // field (ResearchBriefSchema.relatedTopics has `.default([])`). Zod still
    // validates the reply, so the schema stays as the chapter prints it.
    providerOptions: { openai: { strictJsonSchema: false } },
  });
  return { object: object as T, usage: { totalTokens: usage?.totalTokens } };
}
