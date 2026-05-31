/**
 * Tests for state contract fixes:
 * - Fix #2: hitl_approval removed from StepEnum (all remaining values are reachable)
 */
import { describe, it, expect } from "vitest";
import { StepEnum, DomainEnum } from "@customer-support/contracts";

describe("StepEnum", () => {
  it("contains all reachable steps", () => {
    const steps = StepEnum.options;
    expect(steps).toContain("triage");
    expect(steps).toContain("hardware_diag");
    expect(steps).toContain("billing_check");
    expect(steps).toContain("scheduling");
    expect(steps).toContain("faq_lookup");
    expect(steps).toContain("resolved");
  });

  it("does NOT contain hitl_approval (removed dead step)", () => {
    const steps = StepEnum.options;
    expect(steps).not.toContain("hitl_approval");
  });

  it("validates valid step", () => {
    expect(StepEnum.safeParse("triage").success).toBe(true);
    expect(StepEnum.safeParse("resolved").success).toBe(true);
  });

  it("rejects invalid step", () => {
    expect(StepEnum.safeParse("unknown").success).toBe(false);
    expect(StepEnum.safeParse("hitl_approval").success).toBe(false);
  });
});

describe("DomainEnum", () => {
  it("contains all four domains", () => {
    const domains = DomainEnum.options;
    expect(domains).toEqual(["hardware", "billing", "scheduling", "faq"]);
  });
});
