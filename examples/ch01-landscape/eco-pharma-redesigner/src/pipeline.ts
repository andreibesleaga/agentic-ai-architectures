import { generateObject } from 'ai';
import { google } from '@ai-sdk/google';
import { z } from 'zod';
import { VisionOutputSchema, ESGOutputSchema, FinalReportSchema } from './schemas';

type VisionOutput = z.infer<typeof VisionOutputSchema>;
type ESGOutput = z.infer<typeof ESGOutputSchema>;

// Agent 1: Vision & Context Extraction
export async function runVisionAgent(imageBuffer: Buffer, drugSpecs: string) {
  const { object } = await generateObject({
    model: google('gemini-2.5-flash-lite'),
    schema: VisionOutputSchema,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: `Extract the materials from this packaging image. Also extract the key chemical constraints from these specs: ${drugSpecs}` },
          { type: 'image', image: imageBuffer }
        ]
      }
    ]
  });
  return object;
}

// Agent 2: Sustainability Proposer
export async function runESGAgent(context: VisionOutput) {
  const { object } = await generateObject({
    model: google('gemini-2.5-flash-lite'),
    schema: ESGOutputSchema,
    prompt: `Given these current materials: ${context.currentMaterials.join(', ')}. Propose 3 highly sustainable alternative packaging materials.`
  });
  return object;
}

// Agent 3 & 4 Combined: Auditor & Synthesizer
export async function runAuditorAgent(context: VisionOutput, proposals: ESGOutput) {
  const { object } = await generateObject({
    model: google('gemini-2.5-flash-lite'),
    schema: FinalReportSchema,
    prompt: `
      You are an FDA Auditor. 
      Drug Constraints: ${context.chemicalConstraints.join(', ')}.
      ESG Proposals: ${JSON.stringify(proposals.proposedAlternatives)}.
      
      Task: Reject any proposals that violate the drug constraints (e.g., paper fails moisture barriers). 
      Output the final approved redesign.
    `
  });
  return object;
}