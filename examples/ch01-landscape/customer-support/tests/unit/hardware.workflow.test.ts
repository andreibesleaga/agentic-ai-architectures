import { describe, it, expect, vi } from "vitest";
import { runHardwareWorkflow } from "@customer-support/use-cases";

const mockLlm = {
  generateStructured: vi.fn(),
  generateText: vi.fn(),
};
const mockModel = {} as any;
const mockMcpTool = vi.fn();
const mockEmit = vi.fn();

describe("Hardware Workflow", () => {
  it("completes full diagnostic flow with active warranty", async () => {
    // Step 1: Extract device info
    mockLlm.generateStructured.mockResolvedValueOnce({
      deviceSku: "LAP-PRO-15",
      issueType: "cracked screen",
    });

    // Step 2: Lookup warranty
    mockMcpTool.mockResolvedValueOnce([
      {
        id: 1,
        tier: "premium",
        status: "active",
        expiry_date: "2028-01-01",
        product_name: "ProBook Laptop 15\"",
      },
    ]);

    // Step 3: Diagnose
    mockLlm.generateStructured.mockResolvedValueOnce({
      deviceSku: "LAP-PRO-15",
      issueType: "cracked screen",
      warrantyValid: true,
      warrantyTier: "premium",
      recommendedAction: "replace",
      estimatedCost: 0,
    });

    // Step 4: Lookup customer + create claim
    mockMcpTool.mockResolvedValueOnce({ id: 1, name: "Alice" });
    mockMcpTool.mockResolvedValueOnce({ id: 1 });

    const result = await runHardwareWorkflow({
      clientId: "CLT-001",
      message: "My laptop screen is cracked",
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    expect(result.actionsTaken).toContain("Diagnosed: cracked screen");
    expect(result.actionsTaken).toContain("Action: replace");

    // Should have emitted widget
    const widgetEvent = mockEmit.mock.calls.find(
      (c) => c[0].type === "TOOL_CALL_ARGS"
    );
    expect(widgetEvent).toBeDefined();
    const args = JSON.parse(widgetEvent![0].data.args);
    expect(args.widget).toBe("ReplacementShippingForm");
  });
});
