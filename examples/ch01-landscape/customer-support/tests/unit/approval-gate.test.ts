import { describe, it, expect } from "vitest";
import {
  validateApprovalDecision,
  shouldRequireApproval,
} from "@customer-support/use-cases";

describe("Approval Gate", () => {
  it("validates approve transition from pending", () => {
    const result = validateApprovalDecision("pending", {
      claimId: 1,
      approved: true,
      approvedBy: "manager",
    });
    expect(result.valid).toBe(true);
    expect(result.targetStatus).toBe("approved");
  });

  it("validates reject transition from pending", () => {
    const result = validateApprovalDecision("pending", {
      claimId: 1,
      approved: false,
      approvedBy: "manager",
    });
    expect(result.valid).toBe(true);
    expect(result.targetStatus).toBe("rejected");
  });

  it("rejects invalid transitions", () => {
    const result = validateApprovalDecision("completed", {
      claimId: 1,
      approved: true,
      approvedBy: "manager",
    });
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();
  });

  it("requires approval for refunds", () => {
    expect(shouldRequireApproval({ type: "refund" })).toBe(true);
  });

  it("requires approval for paid replacements", () => {
    expect(shouldRequireApproval({ type: "replacement", amount: 500 })).toBe(true);
  });

  it("does not require approval for free repairs", () => {
    expect(shouldRequireApproval({ type: "repair" })).toBe(false);
  });
});
