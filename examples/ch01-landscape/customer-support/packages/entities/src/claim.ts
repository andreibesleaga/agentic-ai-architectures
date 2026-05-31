/**
 * Claim entity — state machine for claim lifecycle.
 */

export type ClaimType = "replacement" | "refund" | "repair";
export type ClaimStatus = "pending" | "approved" | "rejected" | "completed";

export interface ClaimRecord {
  id: number;
  customerId: number;
  warrantyId?: number;
  orderId?: number;
  type: ClaimType;
  status: ClaimStatus;
  amount?: number;
  reason?: string;
  approvedBy?: string;
  createdAt: string;
  resolvedAt?: string;
}

const VALID_TRANSITIONS: Record<ClaimStatus, ClaimStatus[]> = {
  pending: ["approved", "rejected"],
  approved: ["completed"],
  rejected: [],
  completed: [],
};

export function canTransition(
  from: ClaimStatus,
  to: ClaimStatus
): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function requiresHumanApproval(claim: {
  type: ClaimType;
  amount?: number;
}): boolean {
  if (claim.type === "refund") return true;
  if (claim.type === "replacement" && claim.amount && claim.amount > 0)
    return true;
  return false;
}
