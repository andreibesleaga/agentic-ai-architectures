import { describe, it, expect, vi } from 'vitest';
import { AIMessage, HumanMessage } from '@langchain/core/messages';

// Mock all node functions — graph routing + HITL resume is what we test here.
// Each node returns ONLY its delta message (matches the real nodes); the graph's
// `messages` reducer accumulates. This lets us assert exact message counts and
// catch the quadratic-duplication regression.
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

let threadSeq = 0;
const nextConfig = () => ({ configurable: { thread_id: `test-thread-${threadSeq++}` } });

describe('createRiskGraph', () => {
  it('builds without throwing', () => {
    expect(() => createRiskGraph()).not.toThrow();
  });

  it('first invocation interrupts at awaiting_approval status', async () => {
    const graph = createRiskGraph();
    const result = await graph.invoke(initialState, nextConfig());
    expect(result.status).toBe('awaiting_approval');
  });

  it('accumulates exactly one message per node (no duplication)', async () => {
    const graph = createRiskGraph();
    const result = await graph.invoke(initialState, nextConfig());
    // 1 initial human + research + compliance + analyze + approval_gate = 5.
    expect(result.messages).toHaveLength(5);
  });

  it('HITL resume routes to complete when CISO approves (nodes do NOT re-run)', async () => {
    const nodes = await import('../lib/agent/nodes');
    (nodes.researchNode as ReturnType<typeof vi.fn>).mockClear();
    const graph = createRiskGraph();
    const config = nextConfig();

    await graph.invoke(initialState, config);
    expect(nodes.researchNode).toHaveBeenCalledTimes(1);

    await graph.updateState(config, { approved: true });
    const result = await graph.invoke(null, config);

    expect(result.status).toBe('complete');
    // research/compliance/analysis are NOT re-executed on resume.
    expect(nodes.researchNode).toHaveBeenCalledTimes(1);
    // 5 pre-approval messages + 1 finalize = 6, no re-accumulation.
    expect(result.messages).toHaveLength(6);
  });

  it('HITL resume routes to rejected when CISO rejects', async () => {
    const graph = createRiskGraph();
    const config = nextConfig();
    await graph.invoke(initialState, config);
    await graph.updateState(config, { approved: false });
    const result = await graph.invoke(null, config);
    expect(result.status).toBe('rejected');
    expect(result.messages).toHaveLength(6);
  });
});
