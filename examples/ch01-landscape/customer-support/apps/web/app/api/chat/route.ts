/**
 * POST /api/chat — Main chat endpoint.
 * Streams AG-UI events via SSE to the frontend.
 */
import { NextRequest } from "next/server";
import { buildSupervisorGraph } from "@customer-support/use-cases";
import { llmGateway, callMcpTool } from "@customer-support/adapters";
import { freeModel, initTracing } from "@customer-support/infrastructure";
import { randomUUID } from "crypto";

const CHAT_TIMEOUT_MS = 60_000; // 60 seconds

// Initialize tracing on module load
initTracing();

export async function POST(req: NextRequest) {
  let body: { message?: string; clientId?: string };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { message, clientId } = body;

  if (typeof message !== "string" || message.trim().length === 0) {
    return new Response(JSON.stringify({ error: "message is required and must be a non-empty string" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (typeof clientId !== "string" || clientId.trim().length === 0) {
    return new Response(JSON.stringify({ error: "clientId is required and must be a non-empty string" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const stream = new TransformStream();
  const writer = stream.writable.getWriter();
  const encoder = new TextEncoder();
  const abortController = new AbortController();

  const writeSse = (event: { type: string; data: Record<string, unknown> }) =>
    writer.write(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)).catch(() => {});

  // Run the supervisor graph in the background with timeout
  (async () => {
    const runId = randomUUID();
    const timeout = setTimeout(() => abortController.abort(), CHAT_TIMEOUT_MS);

    try {
      await writeSse({ type: "RUN_STARTED", data: { runId } });

      const graph = buildSupervisorGraph({
        llm: llmGateway,
        model: freeModel,
        mcpTool: callMcpTool,
        emit: (event) => {
          if (!abortController.signal.aborted) {
            writeSse(event);
          }
        },
      });

      await graph.invoke(
        { clientId, userMessage: message },
        { signal: abortController.signal, configurable: { thread_id: randomUUID() } }
      );
    } catch (err) {
      const msgId = randomUUID();
      const errorText = abortController.signal.aborted
        ? "Request timed out. Please try again."
        : `Error: ${err instanceof Error ? err.message : "Unknown error"}`;
      await writeSse({ type: "TEXT_MESSAGE_START", data: { messageId: msgId, role: "assistant", agentName: "System" } });
      await writeSse({ type: "TEXT_MESSAGE_CONTENT", data: { messageId: msgId, content: errorText } });
      await writeSse({ type: "TEXT_MESSAGE_END", data: { messageId: msgId } });
    } finally {
      clearTimeout(timeout);
      await writeSse({ type: "RUN_FINISHED", data: { runId } });
      await writer.close().catch(() => {});
    }
  })();

  return new Response(stream.readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
