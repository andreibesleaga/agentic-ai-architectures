/**
 * Tests for supervisor graph fixes:
 * - Fix #1: Worker nodes have edges to END (graph completes)
 * - Fix #6: Worker error boundaries emit error messages and don't crash graph
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { buildSupervisorGraph } from "@customer-support/use-cases";

const mockLlm = {
  generateStructured: vi.fn(),
  generateText: vi.fn(),
};
const mockModel = {} as any;
const mockMcpTool = vi.fn();
let emittedEvents: Array<{ type: string; data: Record<string, unknown> }>;
const mockEmit = vi.fn((event) => emittedEvents.push(event));

beforeEach(() => {
  vi.clearAllMocks();
  emittedEvents = [];
});

describe("Supervisor Graph — Edges to END", () => {
  it("completes and returns after hardware worker", async () => {
    // Triage → hardware
    mockLlm.generateStructured
      .mockResolvedValueOnce({ domain: "hardware", confidence: 0.9, summary: "cracked screen" })
      // Hardware: extract device info
      .mockResolvedValueOnce({ deviceSku: "LAP-PRO-15", issueType: "cracked screen" })
      // Hardware: diagnose
      .mockResolvedValueOnce({
        deviceSku: "LAP-PRO-15",
        issueType: "cracked screen",
        warrantyValid: true,
        warrantyTier: "premium",
        recommendedAction: "replace",
        estimatedCost: 0,
      });
    // Warranty lookup
    mockMcpTool.mockResolvedValueOnce([{
      id: 1, tier: "premium", status: "active", expiry_date: "2028-01-01", product_name: "ProBook 15",
    }]);
    // Customer lookup + create claim
    mockMcpTool.mockResolvedValueOnce({ id: 1, name: "Alice" });
    mockMcpTool.mockResolvedValueOnce({ id: 1 });

    const graph = buildSupervisorGraph({
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    const result = await graph.invoke(
      { clientId: "CLT-001", userMessage: "My laptop screen is cracked" },
      { configurable: { thread_id: "test-1" } }
    );

    // Graph should complete (not hang)
    expect(result.currentStep).toBe("resolved");
    expect(result.domain).toBe("hardware");
  });

  it("completes and returns after faq worker", async () => {
    // Triage → faq
    mockLlm.generateStructured
      .mockResolvedValueOnce({ domain: "faq", confidence: 0.8, summary: "warranty status" })
      // FAQ: parse query
      .mockResolvedValueOnce({ queryType: "warranty_status", productSku: "LAP-PRO-15" });
    // FAQ: generate text
    mockLlm.generateText.mockResolvedValueOnce("Your warranty covers...");
    // Warranty lookup + customer lookup
    mockMcpTool.mockResolvedValueOnce([{
      product_name: "ProBook 15", tier: "premium", purchase_date: "2024-01-01",
      expiry_date: "2028-01-01", status: "active", sku: "LAP-PRO-15",
    }]);
    mockMcpTool.mockResolvedValueOnce({ name: "Alice" });

    const graph = buildSupervisorGraph({
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    const result = await graph.invoke(
      { clientId: "CLT-001", userMessage: "What's my warranty status?" },
      { configurable: { thread_id: "test-2" } }
    );

    expect(result.currentStep).toBe("resolved");
    expect(result.domain).toBe("faq");
  });
});

describe("Supervisor Graph — Worker Error Boundaries", () => {
  it("catches billing worker error and emits error message", async () => {
    // Triage → billing
    mockLlm.generateStructured.mockResolvedValueOnce({
      domain: "billing", confidence: 0.9, summary: "refund request",
    });
    // Billing: identifyOrder → throws (no orders found)
    mockMcpTool.mockResolvedValueOnce([]); // empty orders

    const graph = buildSupervisorGraph({
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    // Should NOT throw — error boundary catches it
    const result = await graph.invoke(
      { clientId: "CLT-999", userMessage: "I want a refund" },
      { configurable: { thread_id: "test-3" } }
    );

    expect(result.currentStep).toBe("resolved");

    // Error message should have been emitted
    const errorContent = emittedEvents.find(
      (e) => e.type === "TEXT_MESSAGE_CONTENT" && (e.data.content as string).includes("encountered an issue")
    );
    expect(errorContent).toBeDefined();
  });

  it("catches hardware worker error and still completes graph", async () => {
    // Triage → hardware
    mockLlm.generateStructured.mockResolvedValueOnce({
      domain: "hardware", confidence: 0.9, summary: "broken device",
    });
    // Hardware: extract device info → LLM fails
    mockLlm.generateStructured.mockRejectedValueOnce(new Error("LLM service unavailable"));

    const graph = buildSupervisorGraph({
      llm: mockLlm,
      model: mockModel,
      mcpTool: mockMcpTool,
      emit: mockEmit,
    });

    const result = await graph.invoke(
      { clientId: "CLT-001", userMessage: "My device is broken" },
      { configurable: { thread_id: "test-4" } }
    );

    expect(result.currentStep).toBe("resolved");
    expect(result.result).toHaveProperty("status", "error");
  });
});
