/**
 * Triage node — classifies the customer's message and determines routing.
 */
import { TriageResultSchema, type Domain } from "@customer-support/contracts";
import type { LlmGateway } from "../types.js";
import type { LanguageModelV4 } from "@ai-sdk/provider";

const TRIAGE_SYSTEM_PROMPT = `You are a customer support triage agent for a consumer electronics company.

Your job is to classify the customer's message into exactly one of these domains:
- "hardware" — device issues, broken screens, hardware failures, replacement requests
- "billing" — refund requests, payment issues, order disputes, returns
- "scheduling" — technician visit requests, on-site repair appointments
- "faq" — warranty status inquiries, coverage questions, general product info

Respond with the domain classification, a confidence score (0-1), and a brief summary.`;

export async function triageMessage(
  message: string,
  llm: LlmGateway,
  model: LanguageModelV4
): Promise<{ domain: Domain; confidence: number; summary: string }> {
  const result = await llm.generateStructured({
    model,
    schema: TriageResultSchema,
    system: TRIAGE_SYSTEM_PROMPT,
    prompt: `Customer message: "${message}"`,
  });

  return result;
}
