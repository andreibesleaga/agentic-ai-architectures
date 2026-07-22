// lib/services/scorer.ts
//
// Risk-scoring seam. When an OpenAI key is present it uses the Vercel AI SDK's
// `generateObject` with a Zod schema for a structured, validated score (no
// regex parsing of free text). Without a key it falls back to a deterministic
// offline heuristic so the demo — and the CLI in scripts/run-audit.ts — runs
// fully keyless.
import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { z } from 'zod';

export interface RiskScoreInput {
  complianceGaps: string[];
  breachNews?: string;
}

export interface RiskScore {
  score: number;
  rationale: string;
}

const RiskScoreSchema = z.object({
  score: z
    .number()
    .int()
    .min(0)
    .max(100)
    .describe('Overall vendor risk score, 0 (negligible) to 100 (critical).'),
  rationale: z.string().describe('One or two sentence justification for the score.'),
});

const clamp = (n: number): number => Math.min(100, Math.max(0, Math.round(n)));

// Heuristic: any recent news that references a breach/leak/compromise and is not
// an explicit "no breaches found" statement counts as a live exposure signal.
function mentionsBreach(news?: string): boolean {
  if (!news) return false;
  const hasSignal = /breach|leak|compromis|exposed|exfiltrat/i.test(news);
  const negated = /no (confirmed |recent |known )?(data )?(breach|leak|incident)/i.test(news);
  return hasSignal && !negated;
}

export function offlineRiskScore(input: RiskScoreInput): RiskScore {
  const gapPenalty = input.complianceGaps.length * 20;
  const breachPenalty = mentionsBreach(input.breachNews) ? 25 : 0;
  const score = clamp(15 + gapPenalty + breachPenalty);
  const parts = [
    `${input.complianceGaps.length} policy gap(s) contributed ${gapPenalty} points`,
    breachPenalty > 0 ? 'recent breach signals added 25 points' : 'no active breach signals',
  ];
  return {
    score,
    rationale: `Offline heuristic score: ${parts.join('; ')}.`,
  };
}

export async function scoreVendorRisk(input: RiskScoreInput): Promise<RiskScore> {
  // Keyless offline fallback — deterministic, no network call.
  if (!process.env.OPENAI_API_KEY) {
    return offlineRiskScore(input);
  }

  const { object } = await generateObject({
    model: openai('gpt-4o'),
    schema: RiskScoreSchema,
    system:
      'You are a Senior CISO Auditor. Evaluate the vendor risk and return a numeric risk score between 0 and 100, where 100 is maximum risk, plus a brief justification.',
    prompt: `Compliance gaps: ${input.complianceGaps.join('; ') || 'None.'}\nRecent breach news: ${input.breachNews ?? 'None found.'}`,
  });

  return { score: clamp(object.score), rationale: object.rationale };
}
