import { createRiskGraph } from '@/lib/agent/graph';
import { HumanMessage } from '@langchain/core/messages';
import { randomUUID } from 'crypto';

export async function POST(req: Request) {
  const { vendorUrl } = await req.json();

  const graph = createRiskGraph();
  // Run under a thread_id so the pre-approval state is checkpointed. The graph
  // interrupts after approval_gate; research/compliance/analysis do NOT re-run
  // when the CISO later resumes via /api/approve with this same threadId.
  const threadId = randomUUID();
  const result = await graph.invoke(
    {
      vendorUrl,
      vendorName: '',
      complianceGaps: [],
      riskScore: 0,
      status: 'scanning' as const,
      messages: [new HumanMessage(`Begin vendor risk audit for: ${vendorUrl}`)],
    },
    { configurable: { thread_id: threadId } }
  );

  return Response.json({ ...result, threadId });
}
