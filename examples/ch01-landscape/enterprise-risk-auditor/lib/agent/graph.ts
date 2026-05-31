import { StateGraph, END } from '@langchain/langgraph';
import { AIMessage, BaseMessage } from '@langchain/core/messages';
import { VendorRiskState } from '../types';
import { researchNode, complianceNode, analysisNode, approvalGateNode } from './nodes';

// Routes after the approval gate based on the CISO's decision
function routeApproval(state: VendorRiskState): string {
  if (state.approved === true) return 'finalize';
  if (state.approved === false) return 'reject';
  // No decision yet — graph halts here until re-invoked with approved: true/false
  return END;
}

export const createRiskGraph = () => {
  return new StateGraph<VendorRiskState>({
    channels: {
      messages: {
        value: (p: BaseMessage[], n: BaseMessage[]) => [...p, ...n],
        default: () => [],
      },
      vendorUrl:      { value: (_p: string, n: string) => n ?? _p,                               default: () => '' },
      vendorName:     { value: (_p: string, n: string) => n ?? _p,                               default: () => '' },
      securityData:   { value: (_p: string | undefined, n: string | undefined) => n ?? _p,       default: () => undefined },
      breachNews:     { value: (_p: string | undefined, n: string | undefined) => n ?? _p,       default: () => undefined },
      complianceGaps: { value: (_p: string[], n: string[]) => n ?? _p,                           default: () => [] },
      riskScore:      { value: (_p: number, n: number) => n ?? _p,                               default: () => 0 },
      status:         { value: (_p: VendorRiskState['status'], n: VendorRiskState['status']) => n ?? _p, default: () => 'scanning' as const },
      approved:       { value: (_p: boolean | undefined, n: boolean | undefined) => n ?? _p,    default: () => undefined },
    },
  })
    .addNode('research', researchNode)
    .addNode('compliance', complianceNode)
    .addNode('analyze', analysisNode)
    .addNode('approval_gate', approvalGateNode)
    .addNode('finalize', async (state: VendorRiskState) => ({
      status: 'complete' as const,
      messages: [
        ...state.messages,
        new AIMessage('CISO approved. Final vendor risk report generated.'),
      ],
    }))
    .addNode('reject', async (state: VendorRiskState) => ({
      status: 'rejected' as const,
      messages: [
        ...state.messages,
        new AIMessage('CISO rejected. Vendor flagged for manual security review.'),
      ],
    }))
    .setEntryPoint('research')
    .addEdge('research', 'compliance')
    .addEdge('compliance', 'analyze')
    .addEdge('analyze', 'approval_gate')
    .addConditionalEdges('approval_gate', routeApproval, {
      finalize: 'finalize',
      reject: 'reject',
      [END]: END,
    })
    .addEdge('finalize', END)
    .addEdge('reject', END)
    .compile();
};
