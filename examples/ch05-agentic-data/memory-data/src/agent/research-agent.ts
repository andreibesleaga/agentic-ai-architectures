import { generateObject, embed } from 'ai';
import { openai } from '@ai-sdk/openai';
import { randomUUID } from 'crypto';
import {
  ResearchBriefSchema,
  ResearchBrief,
  ingestTelemetryEvent,
  AgentTelemetryEvent
} from '../validation/schemas.js';
import { NormalizedIngestionResult } from '../types.js';

const AGENT_ID   = 'research-agent-01';
const WORKFLOW_ID = 'ch05-data-stack-demo';

/**
 * Simplified AgenticIngestionOrchestrator (ch05 5.2).
 * The production version routes to FireCrawl or LlamaParse.
 * Here the LLM itself generates the normalised content so no
 * additional API keys are required.
 */
export async function ingestTopic(topic: string): Promise<NormalizedIngestionResult> {
  return {
    sourceId: `topic:${topic.toLowerCase().replace(/\s+/g, '-')}`,
    contentType: 'generated',
    rawMarkdown: `# Research Topic: ${topic}\n\nInitiating structured research pipeline...`,
    extractionTimestamp: Date.now(),
    metadata: { topic, pipelineStep: 'ingestion' }
  };
}

/**
 * Calls text-embedding-3-small to produce a 1536-dim vector.
 * Used to store and retrieve memories from HybridMemoryVault (ch05 5.4).
 */
export async function getEmbedding(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: openai.embedding('text-embedding-3-small'),
    value: text
  });
  return embedding;
}

function buildTelemetryEvent(
  eventType: AgentTelemetryEvent['eventType'],
  latencyMs: number,
  tokensGenerated = 0
): AgentTelemetryEvent {
  return ingestTelemetryEvent({
    eventId: randomUUID(),
    agentId: AGENT_ID,
    workflowId: WORKFLOW_ID,
    timestamp: Date.now(),
    eventType,
    metrics: {
      cpuUsagePercent: Math.random() * 20 + 5, // simulated
      memoryConsumedKb: Math.random() * 512 + 128,
      tokensGenerated,
      latencyMs
    }
  });
}

export interface ResearchResult {
  ingestion: NormalizedIngestionResult;
  brief: ResearchBrief;
  embedding: number[];
  telemetry: AgentTelemetryEvent[];
}

/**
 * Full research pipeline for a single topic:
 *   ingest → LLM structured generation (Zod-validated) → embed → telemetry
 */
export async function researchTopic(topic: string): Promise<ResearchResult> {
  const telemetry: AgentTelemetryEvent[] = [];
  const pipelineStart = Date.now();

  // Step 1: ingest
  telemetry.push(buildTelemetryEvent('TASK_STARTED', 0));
  const ingestion = await ingestTopic(topic);

  // Step 2: generate structured research brief with Zod schema
  telemetry.push(buildTelemetryEvent('TOOL_INVOKED', Date.now() - pipelineStart));
  const llmStart = Date.now();

  const { object, usage } = await generateObject({
    model: openai('gpt-4o-mini'),
    schema: ResearchBriefSchema,
    prompt: `You are a research assistant. Produce a concise, accurate research brief about the following topic: "${topic}". Be factual and specific.`
  });

  const llmLatency = Date.now() - llmStart;

  // Step 3: embed the summary for memory storage
  const embedding = await getEmbedding(`${object.topic}: ${object.summary}`);

  // Step 4: emit completion telemetry (Valibot-validated)
  telemetry.push(buildTelemetryEvent(
    'TASK_COMPLETED',
    Date.now() - pipelineStart,
    usage?.totalTokens ?? 0
  ));

  void llmLatency; // logged via telemetry

  return { ingestion, brief: object, embedding, telemetry };
}
