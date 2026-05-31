import { describe, it, expect } from "vitest";
import {
  formatSseEvent,
  textMessageStart,
  textMessageContent,
  textMessageEnd,
  toolCallStart,
  toolCallArgs,
  toolCallEnd,
  agentStateMessage,
  runStarted,
  runFinished,
} from "@customer-support/adapters";

describe("AG-UI Event Presenter", () => {
  it("formats SSE events correctly", () => {
    const event = textMessageStart("msg-1", "Supervisor");
    const sse = formatSseEvent(event);
    expect(sse).toMatch(/^data: /);
    expect(sse).toMatch(/\n\n$/);
    const parsed = JSON.parse(sse.replace("data: ", "").trim());
    expect(parsed.type).toBe("TEXT_MESSAGE_START");
    expect(parsed.data.agentName).toBe("Supervisor");
  });

  it("creates text message lifecycle events", () => {
    const start = textMessageStart("msg-1", "Hardware Specialist");
    expect(start.type).toBe("TEXT_MESSAGE_START");

    const content = textMessageContent("msg-1", "Diagnosing...");
    expect(content.data.content).toBe("Diagnosing...");

    const end = textMessageEnd("msg-1");
    expect(end.type).toBe("TEXT_MESSAGE_END");
  });

  it("creates tool call events", () => {
    const start = toolCallStart("tc-1", "render_widget");
    expect(start.data.toolName).toBe("render_widget");

    const args = toolCallArgs("tc-1", { widget: "ReplacementShippingForm" });
    expect(args.data.toolCallId).toBe("tc-1");

    const end = toolCallEnd("tc-1");
    expect(end.type).toBe("TOOL_CALL_END");
  });

  it("creates agent state and run lifecycle events", () => {
    const state = agentStateMessage("Supervisor", "triage");
    expect(state.data.agentName).toBe("Supervisor");

    const started = runStarted("run-1");
    expect(started.type).toBe("RUN_STARTED");

    const finished = runFinished("run-1");
    expect(finished.type).toBe("RUN_FINISHED");
  });
});
