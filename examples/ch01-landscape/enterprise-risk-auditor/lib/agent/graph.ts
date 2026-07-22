import { StateGraph, END, type BaseCheckpointSaver } from '@langchain/langgraph';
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

// When a `checkpointer` is supplied the graph interrupts *after* the approval
// gate, persists the audited state under the run's thread_id, and can later be
// resumed with the CISO's decision without re-executing research/compliance/
// analysis. Without a checkpointer the graph simply halts at END (used by unit
// tests, which exercise routing without persistence).
export const createRiskGraph = (checkpointer?: BaseCheckpointSaver) => {
  const workflow = new StateGraph<VendorRiskState>({
    channels: {
      // Reducer accumulates the per-node message deltas; nodes must return ONLY
      // their new message(s), never the full history, or messages duplicate.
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
    .addNode('finalize', async () => ({
      status: 'complete' as const,
      messages: [new AIMessage('CISO approved. Final vendor risk report generated.')],
    }))
    .addNode('reject', async () => ({
      status: 'rejected' as const,
      messages: [new AIMessage('CISO rejected. Vendor flagged for manual security review.')],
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
    .addEdge('reject', END);

  return checkpointer
    ? workflow.compile({ checkpointer, interruptAfter: ['approval_gate'] })
    : workflow.compile();
};
