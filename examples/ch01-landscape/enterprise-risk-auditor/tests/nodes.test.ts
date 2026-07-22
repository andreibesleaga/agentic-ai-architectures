import { describe, it, expect, vi } from 'vitest';
import { HumanMessage } from '@langchain/core/messages';
import { VendorRiskState } from '../lib/types';

vi.mock('../lib/services/auditor', () => ({
  gatherIntelligence: vi.fn().mockResolvedValue({
    docs: 'MFA supported. SOC2 certified.',
    news: 'No breaches found.',
  }),
}));

vi.mock('../lib/services/compliance', () => ({
  runComplianceCheck: vi.fn().mockResolvedValue([
    'MFA implementation not explicitly mentioned in security docs.',
  ]),
}));

vi.mock('../lib/services/scorer', () => ({
  scoreVendorRisk: vi.fn().mockResolvedValue({
    score: 72,
    rationale: 'Moderate exposure due to unclear MFA documentation.',
  }),
}));

import {
  researchNode,
  complianceNode,
  analysisNode,
  approvalGateNode,
} from '../lib/agent/nodes';

const baseState: VendorRiskState = {
  messages: [new HumanMessage('Start audit')],
  vendorUrl: 'https://acme.com',
  vendorName: '',
  complianceGaps: [],
  riskScore: 0,
  status: 'scanning',
};

describe('researchNode', () => {
  it('sets securityData, breachNews, vendorName, and status', async () => {
    const result = await researchNode(baseState);
    expect(result.securityData).toContain('MFA');
    expect(result.breachNews).toContain('No breaches');
    expect(result.vendorName).toBe('acme.com');
    expect(result.status).toBe('rag_check');
  });

  it('returns ONLY its own message delta (exactly one message, not the history)', async () => {
    const result = await researchNode(baseState);
    // baseState already has 1 message; a delta-returning node must NOT echo it back.
    expect(result.messages).toHaveLength(1);
    expect(result.messages![0].content).toContain('acme.com');
  });
});

describe('complianceNode', () => {
  it('returns compliance gaps and sets status to analyzing', async () => {
    const state = { ...baseState, securityData: 'MFA supported.' };
    const result = await complianceNode(state);
    expect(result.complianceGaps).toHaveLength(1);
    expect(result.status).toBe('analyzing');
  });

  it('returns exactly one message delta', async () => {
    const result = await complianceNode({ ...baseState, securityData: 'MFA supported.' });
    expect(result.messages).toHaveLength(1);
  });
});

describe('analysisNode', () => {
  it('uses the structured score from the scorer service', async () => {
    const state = {
      ...baseState,
      complianceGaps: ['MFA unclear'],
      breachNews: 'None.',
    };
    const result = await analysisNode(state);
    expect(result.riskScore).toBe(72);
    expect(result.status).toBe('analyzing');
  });

  it('returns exactly one message delta containing the score', async () => {
    const result = await analysisNode({ ...baseState, complianceGaps: [], breachNews: '' });
    expect(result.messages).toHaveLength(1);
    expect(result.messages![0].content).toContain('72');
  });
});

describe('approvalGateNode', () => {
  it('sets status to awaiting_approval', async () => {
    const state = { ...baseState, riskScore: 72, status: 'complete' as const };
    const result = await approvalGateNode(state);
    expect(result.status).toBe('awaiting_approval');
  });

  it('returns exactly one message delta that includes the risk score', async () => {
    const state = { ...baseState, riskScore: 72, status: 'complete' as const };
    const result = await approvalGateNode(state);
    expect(result.messages).toHaveLength(1);
    expect(result.messages![0].content).toContain('72');
  });
});
