// Illustrative reference module: part of the reference clean-architecture adapter layer; not wired into the default Next.js runtime (the app routes use a thinner inline path). Kept for the book's teaching value.
/**
 * AG-UI Event Presenter — formats events for SSE streaming to CopilotKit frontend.
 */

export type AguiEventType =
  | "TEXT_MESSAGE_START"
  | "TEXT_MESSAGE_CONTENT"
  | "TEXT_MESSAGE_END"
  | "TOOL_CALL_START"
  | "TOOL_CALL_ARGS"
  | "TOOL_CALL_END"
  | "STATE_DELTA"
  | "RUN_STARTED"
  | "RUN_FINISHED"
  | "AGENT_STATE_MESSAGE";

export interface AguiEvent {
  type: AguiEventType;
  data: Record<string, unknown>;
}

export function formatSseEvent(event: AguiEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export function textMessageStart(messageId: string, agentName: string): AguiEvent {
  return {
    type: "TEXT_MESSAGE_START",
    data: { messageId, role: "assistant", agentName },
  };
}

export function textMessageContent(messageId: string, content: string): AguiEvent {
  return {
    type: "TEXT_MESSAGE_CONTENT",
    data: { messageId, content },
  };
}

export function textMessageEnd(messageId: string): AguiEvent {
  return {
    type: "TEXT_MESSAGE_END",
    data: { messageId },
  };
}

export function toolCallStart(toolCallId: string, toolName: string): AguiEvent {
  return {
    type: "TOOL_CALL_START",
    data: { toolCallId, toolName },
  };
}

export function toolCallArgs(toolCallId: string, args: Record<string, unknown>): AguiEvent {
  return {
    type: "TOOL_CALL_ARGS",
    data: { toolCallId, args: JSON.stringify(args) },
  };
}

export function toolCallEnd(toolCallId: string): AguiEvent {
  return {
    type: "TOOL_CALL_END",
    data: { toolCallId },
  };
}

export function agentStateMessage(agentName: string, step: string): AguiEvent {
  return {
    type: "AGENT_STATE_MESSAGE",
    data: { agentName, currentStep: step },
  };
}

export function runStarted(runId: string): AguiEvent {
  return { type: "RUN_STARTED", data: { runId } };
}

export function runFinished(runId: string): AguiEvent {
  return { type: "RUN_FINISHED", data: { runId } };
}
