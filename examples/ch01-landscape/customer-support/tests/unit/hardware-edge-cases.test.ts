/**
 * Tests for hardware workflow edge cases:
 * - Fix #12: Redundant schema .pick().extend() removed — still works
 * - Edge: empty warranty array (no warranty found)
 * - Edge: null customer on claim creation
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { runHardwareWorkflow } from "@customer-support/use-cases";

const mockLlm = {
  generateStructured: vi.fn(),
  generateText: vi.fn(),
};
const mockModel = {} as any;
const mockMcpTool = vi.fn();
const mockEmit = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Hardware Workflow — Edge Cases", () => {
  it("handles expired warranty correctly", async () => {
    mockLlm.generateStructured
      .mockResolvedValueOnce({ deviceSku: "LAP-PRO-15", issueType: "broken hinge" })
      .mockResolvedValueOnce({
        deviceSku: "LAP-PRO-15",
        issueType: "broken hinge",
        warrantyValid: false,
        warrantyTier: "basic",
        recommendedAction: "repair",
        estimatedCost: 250,
      });
    mockMcpTool.mockResolvedValueOnce([{
      id: 1, tier: "basic", status: "expired", expiry_date: "2020-01-01", product_name: "ProBook 15",
    }]);
    mockMcpTool.mockResolvedValueOnce({ id: 1, name: "Alice" }); // customer
    mockMcpTool.mockResolvedValueOnce({ id: 1 }); // claim

    const result = await runHardwareWorkflow({
      clientId: "CLT-001",
      message: "My laptop hinge is broken",
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    expect(result.actionsTaken).toContain("Action: repair");

    // Should emit widget even with expired warranty
    const widgetEvent = mockEmit.mock.calls.find((c) => c[0].type === "TOOL_CALL_ARGS");
    expect(widgetEvent).toBeDefined();
    const args = JSON.parse(widgetEvent![0].data.args);
    expect(args.props.estimatedCost).toBe(250);
  });

  it("handles no warranty records (empty array)", async () => {
    mockLlm.generateStructured
      .mockResolvedValueOnce({ deviceSku: "UNKNOWN-SKU", issueType: "screen flicker" })
      .mockResolvedValueOnce({
        deviceSku: "UNKNOWN-SKU",
        issueType: "screen flicker",
        warrantyValid: false,
        warrantyTier: undefined,
        recommendedAction: "repair",
        estimatedCost: 300,
      });
    // Empty warranty lookup
    mockMcpTool.mockResolvedValueOnce([]);
    // Customer exists but no warranty
    mockMcpTool.mockResolvedValueOnce({ id: 2, name: "Bob" });
    mockMcpTool.mockResolvedValueOnce({ id: 2 });

    const result = await runHardwareWorkflow({
      clientId: "CLT-002",
      message: "My screen is flickering",
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    expect(result.actionsTaken).toContain("Action: repair");

    // Response should mention expired/no warranty
    const textEvent = mockEmit.mock.calls.find(
      (c) => c[0].type === "TEXT_MESSAGE_CONTENT" && (c[0].data.content as string).includes("expired")
    );
    expect(textEvent).toBeDefined();
  });

  it("handles null customer gracefully (no claim created)", async () => {
    mockLlm.generateStructured
      .mockResolvedValueOnce({ deviceSku: "LAP-PRO-15", issueType: "dead battery" })
      .mockResolvedValueOnce({
        deviceSku: "LAP-PRO-15",
        issueType: "dead battery",
        warrantyValid: true,
        warrantyTier: "premium",
        recommendedAction: "replace",
        estimatedCost: 0,
      });
    mockMcpTool.mockResolvedValueOnce([{
      id: 1, tier: "premium", status: "active", expiry_date: "2028-01-01", product_name: "ProBook 15",
    }]);
    // Customer lookup returns null
    mockMcpTool.mockResolvedValueOnce(null);

    const result = await runHardwareWorkflow({
      clientId: "CLT-UNKNOWN",
      message: "Battery is dead",
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    // Should still complete without throwing
    expect(result.actionsTaken).toContain("Action: replace");
    // create_claim should NOT have been called (only 2 MCP calls: warranty + customer)
    expect(mockMcpTool).toHaveBeenCalledTimes(2);
  });
});
