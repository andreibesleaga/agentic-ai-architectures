import { describe, it, expect, vi } from "vitest";
import { runFaqWorkflow } from "@customer-support/use-cases";

const mockLlm = {
  generateStructured: vi.fn(),
  generateText: vi.fn(),
};
const mockModel = {} as any;
const mockMcpTool = vi.fn();
const mockEmit = vi.fn();

describe("FAQ Workflow", () => {
  it("looks up warranty and renders status card", async () => {
    // Step 1: Parse query
    mockLlm.generateStructured.mockResolvedValueOnce({
      queryType: "warranty_status",
      productSku: "LAP-PRO-15",
    });

    // Step 2: Lookup warranty
    mockMcpTool.mockResolvedValueOnce([
      {
        product_name: "ProBook Laptop 15\"",
        tier: "premium",
        purchase_date: "2025-01-15",
        expiry_date: "2027-01-15",
        status: "active",
        sku: "LAP-PRO-15",
      },
    ]);

    // Step 2: Lookup customer
    mockMcpTool.mockResolvedValueOnce({ name: "Alice Johnson" });

    // Step 3: Generate coverage text
    mockLlm.generateText.mockResolvedValueOnce(
      "Your premium warranty covers parts, labor, accidental damage, and shipping until January 2027."
    );

    const result = await runFaqWorkflow({
      clientId: "CLT-001",
      message: "What's my warranty status?",
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    expect(result.status).toBe("resolved");
    expect(result.requiresHumanApproval).toBe(false);

    // Should have emitted WarrantyStatusCard
    const widgetEvent = mockEmit.mock.calls.find(
      (c) => c[0].type === "TOOL_CALL_ARGS"
    );
    expect(widgetEvent).toBeDefined();
    const args = JSON.parse(widgetEvent![0].data.args);
    expect(args.widget).toBe("WarrantyStatusCard");
    expect(args.props.productName).toBe("ProBook Laptop 15\"");
  });

  it("handles no warranty records", async () => {
    mockLlm.generateStructured.mockResolvedValueOnce({
      queryType: "warranty_status",
    });
    mockMcpTool.mockResolvedValueOnce([]); // no warranties
    mockMcpTool.mockResolvedValueOnce(null); // no customer

    const result = await runFaqWorkflow({
      clientId: "CLT-UNKNOWN",
      message: "Do I have a warranty?",
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    expect(result.status).toBe("resolved");
  });
});
