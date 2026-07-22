/**
 * LlmGateway — the single source of truth for the LLM dependency-injection
 * boundary. Both the adapters layer (concrete implementation) and the
 * use-cases layer (consumers) import this interface from contracts so the
 * shape can never drift between them.
 */
import type { LanguageModelV4 } from "@ai-sdk/provider";
import type { ZodType } from "zod";

export interface LlmGateway {
  generateStructured<T>(opts: {
    model: LanguageModelV4;
    schema: ZodType<T>;
    prompt: string;
    system?: string;
  }): Promise<T>;

  generateText(opts: {
    model: LanguageModelV4;
    prompt: string;
    system?: string;
  }): Promise<string>;
}
