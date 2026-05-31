/**
 * Shared types for use-cases layer — dependency injection interfaces.
 */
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

export type McpToolCaller = <T = unknown>(
  toolName: string,
  args: Record<string, unknown>
) => Promise<T>;

export type EventEmitter = (event: {
  type: string;
  data: Record<string, unknown>;
}) => void;

export interface WorkerContext {
  clientId: string;
  message: string;
  llm: LlmGateway;
  model: LanguageModelV1;
  mcpTool: McpToolCaller;
  emit: EventEmitter;
}
