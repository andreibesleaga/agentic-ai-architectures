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

vi.mock('ai', () => ({
  generateText: vi.fn().mockResolvedValue({
    text: 'Risk Score: 72. The vendor has moderate exposure due to unclear MFA documentation.',
  }),
}));

vi.mock('@ai-sdk/openai', () => ({
  openai: vi.fn().mockReturnValue('mock-model'),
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

  it('returns exactly one delta message (no history duplication)', async () => {
    // The `messages` channel reducer accumulates, so each node must return ONLY
    // its own new message. Returning [...state.messages, msg] here caused
    // quadratic duplication — lock it to exactly 1.
    const stateWithHistory = {
      ...baseState,
      messages: [new HumanMessage('a'), new HumanMessage('b'), new HumanMessage('c')],
    };
    const result = await researchNode(stateWithHistory);
    expect(result.messages).toHaveLength(1);
  });
});

describe('complianceNode', () => {
  it('returns compliance gaps and sets status to analyzing', async () => {
    const state = { ...baseState, securityData: 'MFA supported.' };
    const result = await complianceNode(state);
    expect(result.complianceGaps).toHaveLength(1);
    expect(result.status).toBe('analyzing');
  });

  it('returns exactly one delta message', async () => {
    const state = {
      ...baseState,
      securityData: 'MFA supported.',
      messages: [new HumanMessage('a'), new HumanMessage('b')],
    };
    const result = await complianceNode(state);
    expect(result.messages).toHaveLength(1);
  });
});

describe('analysisNode', () => {
  it('extracts numeric risk score 72 from LLM text', async () => {
    const state = {
      ...baseState,
      complianceGaps: ['MFA unclear'],
      breachNews: 'None.',
    };
    const result = await analysisNode(state);
    expect(result.riskScore).toBe(72);
    expect(result.status).toBe('complete');
  });

  it('clamps score to 0–100 range', async () => {
    const { generateText } = await import('ai');
    (generateText as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      text: 'Risk Score: 999 — extreme risk.',
    });
    const result = await analysisNode({ ...baseState, complianceGaps: [], breachNews: '' });
    expect(result.riskScore).toBeLessThanOrEqual(100);
  });

  it('returns exactly one delta message', async () => {
    const state = {
      ...baseState,
      complianceGaps: ['MFA unclear'],
      breachNews: 'None.',
      messages: [new HumanMessage('a'), new HumanMessage('b')],
    };
    const result = await analysisNode(state);
    expect(result.messages).toHaveLength(1);
  });
});

describe('approvalGateNode', () => {
  it('sets status to awaiting_approval', async () => {
    const state = { ...baseState, riskScore: 72, status: 'complete' as const };
    const result = await approvalGateNode(state);
    expect(result.status).toBe('awaiting_approval');
  });

  it('includes the risk score in the message', async () => {
    const state = { ...baseState, riskScore: 72, status: 'complete' as const };
    const result = await approvalGateNode(state);
    const lastMsg = result.messages![result.messages!.length - 1];
    expect(lastMsg.content).toContain('72');
  });

  it('returns exactly one delta message', async () => {
    const state = {
      ...baseState,
      riskScore: 72,
      status: 'complete' as const,
      messages: [new HumanMessage('a'), new HumanMessage('b')],
    };
    const result = await approvalGateNode(state);
    expect(result.messages).toHaveLength(1);
  });
});
