import { z } from 'zod';
import * as v from 'valibot';

// ---------------------------------------------------------
// 1. Zod: LLM tool schema at the agent boundary
//    Adapted from DatabaseQueryToolSchema in ch05 5.3.
//    .describe() calls compile into JSON Schema hints that
//    guide the model toward valid outputs.
// ---------------------------------------------------------

export const ResearchBriefSchema = z.object({
  topic: z.string()
    .min(1)
    .describe('The research topic that was investigated.'),
  summary: z.string()
    .min(10)
    .describe('A concise 2-3 sentence summary of key findings.'),
  keyPoints: z.array(z.string())
    .min(1)
    .max(5)
    .describe('Bullet-point list of the most important findings, 1-5 items.'),
  category: z.enum(['technology', 'science', 'business', 'other'])
    .describe('The primary domain category of this research.'),
  confidenceScore: z.number()
    .min(0).max(1)
    .describe('Model confidence in the accuracy of this brief, 0.0–1.0.'),
  relatedTopics: z.array(z.string())
    .max(3)
    .default([])
    .describe('Up to 3 related topics worth investigating next.')
}).describe('A structured research brief produced by the research agent.');

export type ResearchBrief = z.infer<typeof ResearchBriefSchema>;

export function validateResearchBrief(rawOutput: unknown): ResearchBrief {
  try {
    return ResearchBriefSchema.parse(rawOutput);
  } catch (err) {
    if (err instanceof z.ZodError) {
      // Format so the LLM can self-correct on the next turn (ch05 5.3 pattern).
      const details = err.issues
        .map(i => `${i.path.join('.')}: ${i.message}`)
        .join(' | ');
      throw new Error(`LLM output validation failed: ${details}`);
    }
    throw err;
  }
}

// ---------------------------------------------------------
// 2. Valibot: high-throughput internal telemetry pipeline
//    Exactly mirrors AgentTelemetryEventSchema from ch05 5.3.
//    Valibot's functional API and <1KB footprint make it
//    optimal for high-frequency internal event validation.
// ---------------------------------------------------------

export const AgentTelemetryEventSchema = v.object({
  eventId: v.pipe(v.string(), v.uuid()),
  agentId: v.string(),
  workflowId: v.string(),
  timestamp: v.number(),
  eventType: v.union([
    v.literal('TASK_STARTED'),
    v.literal('TOOL_INVOKED'),
    v.literal('TASK_COMPLETED'),
    v.literal('TASK_FAILED')
  ]),
  metrics: v.object({
    cpuUsagePercent: v.number(),
    memoryConsumedKb: v.number(),
    tokensGenerated: v.number(),
    latencyMs: v.number()
  })
});

export type AgentTelemetryEvent = v.InferInput<typeof AgentTelemetryEventSchema>;

export function ingestTelemetryEvent(raw: unknown): AgentTelemetryEvent {
  try {
    return v.parse(AgentTelemetryEventSchema, raw);
  } catch (err) {
    // In production, failed events are routed to a DLQ rather than
    // killing the telemetry pipeline (ch05 5.3 pattern).
    console.error('[Telemetry DLQ] Dropped malformed event:', err);
    throw new Error('Telemetry validation failure — event routed to DLQ.');
  }
}
