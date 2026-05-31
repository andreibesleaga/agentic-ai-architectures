import { z } from 'zod';

export const VisionOutputSchema = z.object({
  currentMaterials: z.array(z.string()).describe('Materials visible in the packaging image'),
  chemicalConstraints: z.array(z.string()).describe('Storage requirements from the text'),
});

export const ESGOutputSchema = z.object({
  proposedAlternatives: z.array(z.object({
    material: z.string(),
    reasoning: z.string(),
    sustainabilityScore: z.number().min(1).max(10)
  }))
});

export const FinalReportSchema = z.object({
  originalState: VisionOutputSchema,
  rejectedProposals: z.array(z.object({
    material: z.string(),
    rejectionReason: z.string()
  })),
  approvedRedesign: z.object({
    material: z.string(),
    justification: z.string()
  })
});