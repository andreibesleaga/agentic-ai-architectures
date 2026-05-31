import { describe, it, expect, vi } from "vitest";
import { runSchedulingWorkflow } from "@customer-support/use-cases";

const mockLlm = {
  generateStructured: vi.fn(),
  generateText: vi.fn(),
};
const mockModel = {} as any;
const mockMcpTool = vi.fn();
const mockEmit = vi.fn();

describe("Scheduling Workflow", () => {
  it("proposes available time slots", async () => {
    // Step 1: Extract issue
    mockLlm.generateStructured.mockResolvedValueOnce({
      issueDescription: "Tablet screen replacement",
      preferredDate: "2030-06-15",
    });

    // Step 2: Check available slots
    mockMcpTool.mockResolvedValueOnce({
      date: "2030-06-15",
      availableSlots: ["09:00-11:00", "14:00-16:00", "16:00-18:00"],
    });

    const result = await runSchedulingWorkflow({
      clientId: "CLT-003",
      message: "I need a technician to fix my tablet on June 15th",
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    expect(result.status).toBe("resolved");
    expect(result.requiresHumanApproval).toBe(false);

    // Should have emitted AppointmentScheduler
    const widgetEvent = mockEmit.mock.calls.find(
      (c) => c[0].type === "TOOL_CALL_ARGS"
    );
    expect(widgetEvent).toBeDefined();
    const args = JSON.parse(widgetEvent![0].data.args);
    expect(args.widget).toBe("AppointmentScheduler");
    expect(args.props.availableSlots).toHaveLength(3);
  });
});
