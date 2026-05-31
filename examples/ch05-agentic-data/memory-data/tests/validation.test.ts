import { describe, it, expect } from 'vitest';
import {
  ResearchBriefSchema,
  validateResearchBrief,
  AgentTelemetryEventSchema,
  ingestTelemetryEvent
} from '../src/validation/schemas.js';
import * as v from 'valibot';

const validBrief = {
  topic: 'Vector Databases',
  summary: 'Vector databases store high-dimensional embeddings for semantic search.',
  keyPoints: ['HNSW indexing enables sub-linear search', 'pgvector adds vectors to PostgreSQL'],
  category: 'technology' as const,
  confidenceScore: 0.92
};

const validTelemetry = {
  eventId: '123e4567-e89b-12d3-a456-426614174000',
  agentId: 'agent-01',
  workflowId: 'wf-001',
  timestamp: Date.now(),
  eventType: 'TASK_COMPLETED' as const,
  metrics: {
    cpuUsagePercent: 12.5,
    memoryConsumedKb: 256,
    tokensGenerated: 480,
    latencyMs: 1200
  }
};

describe('ResearchBriefSchema (Zod)', () => {
  it('parses a valid research brief', () => {
    const result = validateResearchBrief(validBrief);
    expect(result.topic).toBe('Vector Databases');
    expect(result.category).toBe('technology');
    expect(result.confidenceScore).toBe(0.92);
  });

  it('applies default empty array for relatedTopics when omitted', () => {
    const result = ResearchBriefSchema.parse(validBrief);
    expect(result.relatedTopics).toEqual([]);
  });

  it('throws a human-readable error for invalid LLM output', () => {
    expect(() =>
      validateResearchBrief({ topic: '', summary: 'x', keyPoints: [], category: 'tech', confidenceScore: 1.5 })
    ).toThrowError(/LLM output validation failed/);
  });

  it('rejects confidenceScore outside 0-1 range', () => {
    expect(() =>
      validateResearchBrief({ ...validBrief, confidenceScore: 1.5 })
    ).toThrow();
  });

  it('rejects invalid category enum value', () => {
    expect(() =>
      validateResearchBrief({ ...validBrief, category: 'finance' })
    ).toThrow();
  });

  it('rejects summary shorter than 10 characters', () => {
    expect(() =>
      validateResearchBrief({ ...validBrief, summary: 'Short' })
    ).toThrow();
  });
});

describe('AgentTelemetryEventSchema (Valibot)', () => {
  it('parses a valid telemetry event', () => {
    const result = ingestTelemetryEvent(validTelemetry);
    expect(result.eventType).toBe('TASK_COMPLETED');
    expect(result.metrics.tokensGenerated).toBe(480);
  });

  it('accepts all valid eventType literals', () => {
    const types = ['TASK_STARTED', 'TOOL_INVOKED', 'TASK_COMPLETED', 'TASK_FAILED'] as const;
    types.forEach(eventType => {
      expect(() =>
        ingestTelemetryEvent({ ...validTelemetry, eventType })
      ).not.toThrow();
    });
  });

  it('throws for malformed UUID eventId', () => {
    expect(() =>
      ingestTelemetryEvent({ ...validTelemetry, eventId: 'not-a-uuid' })
    ).toThrowError(/Telemetry validation failure/);
  });

  it('throws for unknown eventType (DLQ routing)', () => {
    expect(() =>
      ingestTelemetryEvent({ ...validTelemetry, eventType: 'UNKNOWN_EVENT' })
    ).toThrowError(/Telemetry validation failure/);
  });

  it('can be used directly via v.parse for raw access', () => {
    const result = v.parse(AgentTelemetryEventSchema, validTelemetry);
    expect(result.agentId).toBe('agent-01');
  });
});
