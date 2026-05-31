/**
 * Scheduling Worker — Mastra-style deterministic workflow.
 *
 * Steps: identify_issue → check_slots → propose_slots → book
 */
import { randomUUID } from "crypto";
import { z } from "zod";
import type { WorkerContext } from "../types.js";

export async function runSchedulingWorkflow(ctx: WorkerContext) {
  const { clientId, message, llm, model, mcpTool, emit } = ctx;

  // Step 1: Identify issue type via LLM
  const issueInfo = await llm.generateStructured({
    model,
    schema: z.object({
      issueDescription: z.string(),
      preferredDate: z.string().optional(),
    }),
    system:
      "Extract the issue description and any preferred date from the customer message. If no date is mentioned, suggest tomorrow's date in YYYY-MM-DD format.",
    prompt: `Customer message: "${message}"`,
  });

  // Step 2: Check available slots via MCP
  const targetDate =
    issueInfo.preferredDate ?? new Date(Date.now() + 86400000).toISOString().split("T")[0];
  const slotsResult = await mcpTool<{ date: string; availableSlots: string[] }>(
    "get_available_slots",
    { date: targetDate }
  );

  // Step 3: Emit AppointmentScheduler widget
  const toolCallId = randomUUID();
  emit({ type: "TOOL_CALL_START", data: { toolCallId, toolName: "render_widget" } });
  emit({
    type: "TOOL_CALL_ARGS",
    data: {
      toolCallId,
      args: JSON.stringify({
        widget: "AppointmentScheduler",
        props: {
          availableSlots: slotsResult.availableSlots.map((slot) => ({
            date: targetDate,
            timeSlot: slot,
          })),
          issueDescription: issueInfo.issueDescription,
          clientId,
        },
      }),
    },
  });
  emit({ type: "TOOL_CALL_END", data: { toolCallId } });

  // Final text response
  const msgId = randomUUID();
  emit({
    type: "TEXT_MESSAGE_START",
    data: { messageId: msgId, role: "assistant", agentName: "Scheduling Specialist" },
  });
  const slotsText =
    slotsResult.availableSlots.length > 0
      ? `I found ${slotsResult.availableSlots.length} available time slots on ${targetDate}. Please select your preferred time.`
      : `No slots available on ${targetDate}. Please try a different date.`;
  emit({ type: "TEXT_MESSAGE_CONTENT", data: { messageId: msgId, content: slotsText } });
  emit({ type: "TEXT_MESSAGE_END", data: { messageId: msgId } });

  return {
    status: "resolved" as const,
    confidence: 0.9,
    actionsTaken: [
      `Identified issue: ${issueInfo.issueDescription}`,
      `Found ${slotsResult.availableSlots.length} available slots for ${targetDate}`,
    ],
    requiresHumanApproval: false,
  };
}
