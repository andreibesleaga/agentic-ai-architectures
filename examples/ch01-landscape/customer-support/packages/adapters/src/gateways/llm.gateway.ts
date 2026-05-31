/**
 * LLM Gateway — wraps Vercel AI SDK with OpenRouter.
 * Adapters layer: translates between use-cases and infrastructure.
 */
import { generateObject, generateText } from "ai";
import type { LanguageModelV1 } from "ai";
import type { ZodSchema } from "zod";

export interface LlmGateway {
  generateStructured<T>(opts: {
    model: LanguageModelV1;
    schema: ZodSchema<T>;
    prompt: string;
    system?: string;
  }): Promise<T>;

  generateText(opts: {
    model: LanguageModelV1;
    prompt: string;
    system?: string;
  }): Promise<string>;
}

export const llmGateway: LlmGateway = {
  async generateStructured({ model, schema, prompt, system }) {
    const { object } = await generateObject({
      model,
      schema,
      prompt,
      system,
    });
    return object;
  },

  async generateText({ model, prompt, system }) {
    const { text } = await generateText({
      model,
      prompt,
      system,
    });
    return text;
  },
};
