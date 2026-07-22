import { describe, it, expect, vi } from 'vitest';
import { AIMessage, HumanMessage } from '@langchain/core/messages';

// Mock all node functions — graph routing is what we're testing here
vi.mock('../lib/agent/nodes', () => ({
  researchNode: vi.fn().mockResolvedValue({
    securityData: 'MFA supported. SOC2 certified.',
    breachNews: 'No breaches.',
    vendorName: 'acme.com',
    status: 'rag_check',
    messages: [new AIMessage('Research done.')],
  }),
  complianceNode: vi.fn().mockResolvedValue({
    complianceGaps: [],
    status: 'analyzing',
    messages: [new AIMessage('Compliance done.')],
  }),
  analysisNode: vi.fn().mockResolvedValue({
    riskScore: 25,
    status: 'complete',
    messages: [new AIMessage('Analysis done.')],
  }),
  approvalGateNode: vi.fn().mockResolvedValue({
    status: 'awaiting_approval',
    messages: [new AIMessage('Awaiting CISO approval.')],
  }),
}));

import { createRiskGraph } from '../lib/agent/graph';

const initialState = {
  vendorUrl: 'https://acme.com',
  vendorName: '',
  complianceGaps: [] as string[],
  riskScore: 0,
  status: 'scanning' as const,
  messages: [new HumanMessage('Start audit')],
};

describe('createRiskGraph', () => {
  it('builds without throwing', () => {
    expect(() => createRiskGraph()).not.toThrow();
  });

  it('first invocation reaches awaiting_approval status', async () => {
    const graph = createRiskGraph();
    const result = await graph.invoke(initialState);
    expect(result.status).toBe('awaiting_approval');
  });

  it('accumulates message deltas without duplication', async () => {
    const graph = createRiskGraph();
    const result = await graph.invoke(initialState);
    // 1 initial HumanMessage + one delta each from research, compliance,
    // analyze, approval_gate = 5. A node echoing state.messages would blow this up.
    expect(result.messages).toHaveLength(5);
  });

  it('routes to complete when CISO approves', async () => {
    const graph = createRiskGraph();
    const result = await graph.invoke({
      ...initialState,
      vendorName: 'acme.com',
      riskScore: 25,
      status: 'awaiting_approval' as const,
      approved: true,
    });
    expect(result.status).toBe('complete');
  });

  it('routes to rejected when CISO rejects', async () => {
    const graph = createRiskGraph();
    const result = await graph.invoke({
      ...initialState,
      vendorName: 'acme.com',
      riskScore: 25,
      status: 'awaiting_approval' as const,
      approved: false,
    });
    expect(result.status).toBe('rejected');
  });
});
