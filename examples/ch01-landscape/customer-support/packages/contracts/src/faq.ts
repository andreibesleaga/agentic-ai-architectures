import { z } from "zod";

export const WarrantyStatusSchema = z.object({
  productName: z.string(),
  tier: z.string(),
  purchaseDate: z.string(),
  expiryDate: z.string(),
  status: z.string(),
  coverageDetails: z.string(),
});

export type WarrantyStatus = z.infer<typeof WarrantyStatusSchema>;
