import { z } from "zod";

export const HardwareDiagnosisSchema = z.object({
  deviceSku: z.string(),
  issueType: z.string(),
  warrantyValid: z.boolean(),
  warrantyTier: z.string().optional(),
  recommendedAction: z.enum(["replace", "repair", "escalate", "deny"]),
  estimatedCost: z.number().optional(),
});

export type HardwareDiagnosis = z.infer<typeof HardwareDiagnosisSchema>;
