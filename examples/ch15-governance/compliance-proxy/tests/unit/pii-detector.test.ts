import { describe, it, expect } from "vitest";
import { PiiDetector } from "../../src/infrastructure/pii-detector";

const patterns = [
  { name: "email", regex: "[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}" },
  { name: "ssn", regex: "\\b\\d{3}-\\d{2}-\\d{4}\\b" },
  { name: "phone", regex: "\\b\\d{3}[-.\\s]?\\d{3}[-.\\s]?\\d{4}\\b" },
  { name: "credit_card", regex: "\\b\\d{4}[- ]?\\d{4}[- ]?\\d{4}[- ]?\\d{4}\\b" },
];

describe("PiiDetector", () => {
  const detector = new PiiDetector(patterns);

  it("detects email addresses", () => {
    const matches = detector.detect("Contact john@example.com for details");
    expect(matches).toHaveLength(1);
    expect(matches[0]).toEqual({ type: "email", value: "john@example.com" });
  });

  it("detects SSNs", () => {
    const matches = detector.detect("SSN: 123-45-6789");
    expect(matches).toHaveLength(1);
    expect(matches[0].type).toBe("ssn");
  });

  it("detects phone numbers", () => {
    const matches = detector.detect("Call me at 555-123-4567");
    expect(matches).toHaveLength(1);
    expect(matches[0].type).toBe("phone");
  });

  it("detects credit card numbers", () => {
    const matches = detector.detect("Card: 4111 1111 1111 1111");
    expect(matches).toHaveLength(1);
    expect(matches[0].type).toBe("credit_card");
  });

  it("detects multiple PII types in one text", () => {
    const matches = detector.detect("Email john@test.com, SSN 123-45-6789");
    expect(matches.length).toBeGreaterThanOrEqual(2);
    const types = matches.map((m) => m.type);
    expect(types).toContain("email");
    expect(types).toContain("ssn");
  });

  it("returns empty array for clean text", () => {
    const matches = detector.detect("This is a clean message with no PII");
    expect(matches).toHaveLength(0);
  });
});
