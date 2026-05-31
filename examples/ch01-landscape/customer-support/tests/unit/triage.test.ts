import { describe, it, expect, vi } from "vitest";
import { triageMessage } from "@customer-support/use-cases";

const mockLlm = {
  generateStructured: vi.fn(),
  generateText: vi.fn(),
};

const mockModel = {} as any;

describe("Triage", () => {
  it("classifies hardware issues", async () => {
    mockLlm.generateStructured.mockResolvedValueOnce({
      domain: "hardware",
      confidence: 0.95,
      summary: "Customer reports cracked laptop screen",
    });

    const result = await triageMessage("My laptop screen is cracked", mockLlm, mockModel);
    expect(result.domain).toBe("hardware");
    expect(result.confidence).toBeGreaterThan(0.5);
  });

  it("classifies billing issues", async () => {
    mockLlm.generateStructured.mockResolvedValueOnce({
      domain: "billing",
      confidence: 0.9,
      summary: "Customer requests refund for order",
    });

    const result = await triageMessage("I want a refund for my last order", mockLlm, mockModel);
    expect(result.domain).toBe("billing");
  });

  it("classifies scheduling issues", async () => {
    mockLlm.generateStructured.mockResolvedValueOnce({
      domain: "scheduling",
      confidence: 0.85,
      summary: "Customer needs technician visit",
    });

    const result = await triageMessage("I need a technician to fix my tablet", mockLlm, mockModel);
    expect(result.domain).toBe("scheduling");
  });

  it("classifies FAQ queries", async () => {
    mockLlm.generateStructured.mockResolvedValueOnce({
      domain: "faq",
      confidence: 0.8,
      summary: "Customer asking about warranty coverage",
    });

    const result = await triageMessage("What's my warranty status?", mockLlm, mockModel);
    expect(result.domain).toBe("faq");
  });
});
