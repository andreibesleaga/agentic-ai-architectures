// Illustrative reference module: part of the reference clean-architecture adapter layer; not wired into the default Next.js runtime (the app routes use a thinner inline path). Kept for the book's teaching value.
/**
 * Approval Controller — handles HITL approve/reject actions from the manager.
 */

export interface ApprovalRequest {
  claimId: number;
  approved: boolean;
  approvedBy?: string;
}

export interface ApprovalControllerDeps {
  updateClaimStatus: (
    claimId: number,
    status: string,
    approvedBy?: string
  ) => Promise<unknown>;
}

export function createApprovalController(deps: ApprovalControllerDeps) {
  return {
    async handleApproval(req: ApprovalRequest): Promise<{ success: boolean; claim: unknown }> {
      const status = req.approved ? "approved" : "rejected";
      const claim = await deps.updateClaimStatus(
        req.claimId,
        status,
        req.approvedBy ?? "manager"
      );
      return { success: true, claim };
    },
  };
}
