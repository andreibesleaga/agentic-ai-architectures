import { AIMessage } from '@langchain/core/messages';
import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';
import { VendorRiskState } from '../types';
import { gatherIntelligence } from '../services/auditor';
import { runComplianceCheck } from '../services/compliance';

// Node 1: Research — Firecrawl scrapes the vendor's /security page; Tavily searches for breaches
export async function researchNode(state: VendorRiskState): Promise<Partial<VendorRiskState>> {
  const data = await gatherIntelligence(state.vendorUrl);
  const vendorName = state.vendorUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  return {
    securityData: data.docs,
    breachNews: data.news,
    vendorName,
    status: 'rag_check',
    messages: [...state.messages, new AIMessage(`Collected security artifacts for ${vendorName}.`)],
  };
}

// Node 2: Compliance RAG — checks scraped docs against internal security policies
export async function complianceNode(state: VendorRiskState): Promise<Partial<VendorRiskState>> {
  const gaps = await runComplianceCheck(state.securityData ?? '');
  return {
    complianceGaps: gaps,
    status: 'analyzing',
    messages: [...state.messages, new AIMessage(`Identified ${gaps.length} policy deviation(s).`)],
  };
}

// Node 3: Analysis — Vercel AI SDK asks GPT-4o to score the vendor's risk (0–100)
export async function analysisNode(state: VendorRiskState): Promise<Partial<VendorRiskState>> {
  const { text } = await generateText({
    model: openai('gpt-4o'),
    system:
      'You are a Senior CISO Auditor. Evaluate the vendor risk and provide a numeric risk score between 0 and 100, where 100 is maximum risk.',
    prompt: `Compliance gaps: ${state.complianceGaps.join('; ')}.\nRecent breach news: ${state.breachNews ?? 'None found.'}.\nProvide the risk score as a plain integer (e.g. "Risk Score: 72") followed by a brief justification.`,
  });

  // Extract the first integer from the LLM's response; default to 50 if unparseable
  const match = text.match(/\b([0-9]{1,3})\b/);
  const score = match ? Math.min(100, Math.max(0, parseInt(match[1], 10))) : 50;

  return {
    riskScore: score,
    status: 'complete',
    messages: [...state.messages, new AIMessage(text)],
  };
}

// Node 4: Approval Gate — halts the workflow; waits for CISO decision via /api/approve
export async function approvalGateNode(state: VendorRiskState): Promise<Partial<VendorRiskState>> {
  return {
    status: 'awaiting_approval',
    messages: [
      ...state.messages,
      new AIMessage(
        `Audit complete. Risk Score: ${state.riskScore}/100. Awaiting CISO approval to finalize report.`
      ),
    ],
  };
}
