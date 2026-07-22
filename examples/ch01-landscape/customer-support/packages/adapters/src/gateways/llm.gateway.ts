/**
 * LLM Gateway — wraps Vercel AI SDK with OpenRouter.
 * Adapters layer: translates between use-cases and infrastructure.
 *
 * The `LlmGateway` interface lives in @customer-support/contracts so this
 * concrete implementation and the use-cases consumers share one definition.
 */
import { generateObject, generateText } from "ai";
import type { LlmGateway } from "@customer-support/contracts";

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
