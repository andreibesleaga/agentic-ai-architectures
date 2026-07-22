// Illustrative reference module: part of the reference clean-architecture adapter layer; not wired into the default Next.js runtime (the app routes use a thinner inline path). Kept for the book's teaching value.
/**
 * Chat Controller — handles incoming chat requests, invokes the supervisor graph,
 * and streams AG-UI events back to the client.
 */
import { randomUUID } from "crypto";
import type { State } from "@customer-support/contracts";
import {
  formatSseEvent,
  runStarted,
  runFinished,
  textMessageStart,
  textMessageContent,
  textMessageEnd,
  agentStateMessage,
  toolCallStart,
  toolCallArgs,
  toolCallEnd,
} from "../presenters/agui-event.presenter.js";

export interface ChatRequest {
  message: string;
  clientId: string;
}

export interface ChatControllerDeps {
  runSupervisor: (
    clientId: string,
    message: string,
    onEvent: (event: { type: string; data: Record<string, unknown> }) => void
  ) => Promise<State>;
}

export function createChatController(deps: ChatControllerDeps) {
  return {
    async handleChat(
      req: ChatRequest,
      writer: WritableStreamDefaultWriter<Uint8Array>
    ): Promise<void> {
      const encoder = new TextEncoder();
      const write = (event: { type: string; data: Record<string, unknown> }) =>
        writer.write(encoder.encode(formatSseEvent(event as any)));

      const runId = randomUUID();
      await write(runStarted(runId));

      try {
        await deps.runSupervisor(req.clientId, req.message, async (event) => {
          await write(event as any);
        });
      } catch (err) {
        const msgId = randomUUID();
        await write(textMessageStart(msgId, "System"));
        await write(
          textMessageContent(
            msgId,
            `An error occurred: ${err instanceof Error ? err.message : "Unknown error"}`
          )
        );
        await write(textMessageEnd(msgId));
      } finally {
        await write(runFinished(runId));
        await writer.close().catch(() => {});
      }
    },
  };
}
