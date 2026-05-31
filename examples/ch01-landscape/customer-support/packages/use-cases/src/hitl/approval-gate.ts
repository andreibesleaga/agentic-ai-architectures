/**
 * HITL Approval Gate — manages pause/resume for money-involving actions.
 */
import type { ClaimStatus } from "@customer-support/entities";
import { canTransition } from "@customer-support/entities";

export interface PendingApproval {
  claimId: number;
  type: string;
  amount: number;
  reason: string;
  customerName: string;
  clientId: string;
}

export interface ApprovalDecision {
  claimId: number;
  approved: boolean;
  approvedBy: string;
}

export function validateApprovalDecision(
  currentStatus: ClaimStatus,
  decision: ApprovalDecision
): { valid: boolean; targetStatus: ClaimStatus; error?: string } {
  const targetStatus: ClaimStatus = decision.approved ? "approved" : "rejected";

  if (!canTransition(currentStatus, targetStatus)) {
    return {
      valid: false,
      targetStatus,
      error: `Cannot transition from '${currentStatus}' to '${targetStatus}'`,
    };
  }

  return { valid: true, targetStatus };
}

export function shouldRequireApproval(action: {
  type: string;
  amount?: number;
}): boolean {
  if (action.type === "refund") return true;
  if (action.type === "replacement" && action.amount && action.amount > 0) return true;
  return false;
}
