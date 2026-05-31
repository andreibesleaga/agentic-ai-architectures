import { z } from "zod";

export const IssueResolutionSchema = z.object({
  status: z.enum(["resolved", "pending_approval", "escalated", "denied"]),
  confidence: z.number().min(0).max(1),
  actionsTaken: z.array(z.string()),
  requiresHumanApproval: z.boolean(),
});

export type IssueResolution = z.infer<typeof IssueResolutionSchema>;
