import { z } from "zod";

export const ResultSchema = z.object({
  ok: z.boolean(),
  output: z.string().optional(),
  reason: z.string().optional(),
  iterations: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
});

export type Result = z.infer<typeof ResultSchema>;
