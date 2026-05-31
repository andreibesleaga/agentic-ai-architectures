import { describe, it, expect } from "bun:test";
import { PlanSchema, StepSchema } from "../src/schemas.ts";

describe("StepSchema", () => {
  it("accepts a typed tool step", () => {
    const r = StepSchema.safeParse({
      kind: "tool",
      tool: "query_orders",
      args: { customerId: "abc", limit: 5 },
    });
    expect(r.success).toBe(true);
  });

  it("accepts an exec step", () => {
    const r = StepSchema.safeParse({ kind: "exec", command: "echo hi" });
    expect(r.success).toBe(true);
  });

  it("rejects unknown kind", () => {
    const r = StepSchema.safeParse({ kind: "magic" });
    expect(r.success).toBe(false);
  });
});

describe("PlanSchema", () => {
  it("requires at least one step", () => {
    const r = PlanSchema.safeParse({ steps: [] });
    expect(r.success).toBe(false);
  });

  it("accepts a mixed plan", () => {
    const r = PlanSchema.safeParse({
      steps: [
        { kind: "tool", tool: "query_orders", args: { limit: 1 } },
        { kind: "exec", command: "ls" },
      ],
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.steps.length).toBe(2);
  });

  it("rejects non-array steps", () => {
    const r = PlanSchema.safeParse({ steps: "not-an-array" });
    expect(r.success).toBe(false);
  });

  it("rejects entirely malformed input", () => {
    const r = PlanSchema.safeParse({ _parseError: "garbage" });
    expect(r.success).toBe(false);
  });
});
