/**
 * Shared types for use-cases layer — dependency injection interfaces.
 *
 * `LlmGateway` is re-exported from @customer-support/contracts, which owns the
 * single canonical definition shared with the adapters implementation.
 */
import type { LanguageModelV4 } from "@ai-sdk/provider";
import type { LlmGateway } from "@customer-support/contracts";

export type { LlmGateway } from "@customer-support/contracts";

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
  model: LanguageModelV4;
  mcpTool: McpToolCaller;
  emit: EventEmitter;
}
