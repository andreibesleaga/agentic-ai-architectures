import { describe, it, expect, vi } from "vitest";
import { runBillingWorkflow } from "@customer-support/use-cases";

const mockLlm = {
  generateStructured: vi.fn(),
  generateText: vi.fn(),
};
const mockModel = {} as any;
const mockMcpTool = vi.fn();
const mockEmit = vi.fn();

describe("Billing Workflow", () => {
  it("processes refund request with HITL gate", async () => {
    // Step 1: Lookup orders
    mockMcpTool.mockResolvedValueOnce([
      { id: 1, product_name: "ProBook Laptop 15\"", amount: 1299.99 },
    ]);

    // Step 1: LLM identifies order
    mockLlm.generateStructured.mockResolvedValueOnce({ orderId: 1 });

    // Step 2: Check eligibility
    mockMcpTool.mockResolvedValueOnce({
      orderId: 1,
      eligible: true,
      refundAmount: 1299.99,
      reason: "Order delivered — eligible for full refund",
      productName: "ProBook Laptop 15\"",
    });

    // Step 3: Lookup customer
    mockMcpTool.mockResolvedValueOnce({ id: 1, name: "Alice" });

    // Step 3: Create claim
    mockMcpTool.mockResolvedValueOnce({ id: 1, status: "pending" });

    const result = await runBillingWorkflow({
      clientId: "CLT-001",
      message: "I want a refund for my last order",
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    expect(result.status).toBe("pending_approval");
    expect(result.requiresHumanApproval).toBe(true);

    // Should have emitted RefundApprovalCard
    const widgetEvent = mockEmit.mock.calls.find(
      (c) => c[0].type === "TOOL_CALL_ARGS"
    );
    expect(widgetEvent).toBeDefined();
    const args = JSON.parse(widgetEvent![0].data.args);
    expect(args.widget).toBe("RefundApprovalCard");
    expect(args.props.amount).toBe(1299.99);
  });
});
