import { z } from "zod";

export const RefundEligibilitySchema = z.object({
  orderId: z.number(),
  eligible: z.boolean(),
  refundAmount: z.number(),
  reason: z.string(),
});

export type RefundEligibility = z.infer<typeof RefundEligibilitySchema>;
