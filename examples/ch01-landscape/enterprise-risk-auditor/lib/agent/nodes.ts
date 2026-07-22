import { AIMessage } from '@langchain/core/messages';
import { VendorRiskState } from '../types';
import { gatherIntelligence } from '../services/auditor';
import { runComplianceCheck } from '../services/compliance';
import { scoreVendorRisk } from '../services/scorer';

// Each node returns ONLY the message(s) it produced. The `messages` channel
// reducer in graph.ts appends these deltas to the running history — returning
// `[...state.messages, ...]` here would re-append the whole history every step
// and duplicate messages quadratically.

// Node 1: Research — Firecrawl scrapes the vendor's /security page; Tavily searches for breaches
export async function researchNode(state: VendorRiskState): Promise<Partial<VendorRiskState>> {
  const data = await gatherIntelligence(state.vendorUrl);
  const vendorName = state.vendorUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  return {
    securityData: data.docs,
    breachNews: data.news,
    vendorName,
    status: 'rag_check',
    messages: [new AIMessage(`Collected security artifacts for ${vendorName}.`)],
  };
}

// Node 2: Compliance RAG — checks scraped docs against internal security policies
export async function complianceNode(state: VendorRiskState): Promise<Partial<VendorRiskState>> {
  const gaps = await runComplianceCheck(state.securityData ?? '');
  return {
    complianceGaps: gaps,
    status: 'analyzing',
    messages: [new AIMessage(`Identified ${gaps.length} policy deviation(s).`)],
  };
}

// Node 3: Analysis — structured LLM scoring (0–100) via the scorer service seam.
// The scorer returns a schema-validated { score, rationale }; no brittle regex.
export async function analysisNode(state: VendorRiskState): Promise<Partial<VendorRiskState>> {
  const { score, rationale } = await scoreVendorRisk({
    complianceGaps: state.complianceGaps,
    breachNews: state.breachNews,
  });

  return {
    riskScore: score,
    status: 'analyzing',
    messages: [new AIMessage(`Risk Score: ${score}/100. ${rationale}`)],
  };
}

// Node 4: Approval Gate — marks the workflow awaiting the CISO decision. With a
// checkpointer the graph interrupts here (see graph.ts) and resumes via /api/approve.
export async function approvalGateNode(state: VendorRiskState): Promise<Partial<VendorRiskState>> {
  return {
    status: 'awaiting_approval',
    messages: [
      new AIMessage(
        `Audit complete. Risk Score: ${state.riskScore}/100. Awaiting CISO approval to finalize report.`
      ),
    ],
  };
}
