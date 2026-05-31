import { createRiskGraph } from '@/lib/agent/graph';
import { HumanMessage } from '@langchain/core/messages';

export async function POST(req: Request) {
  const { vendorUrl } = await req.json();

  const graph = createRiskGraph();
  const result = await graph.invoke({
    vendorUrl,
    vendorName: '',
    complianceGaps: [],
    riskScore: 0,
    status: 'scanning' as const,
    messages: [new HumanMessage(`Begin vendor risk audit for: ${vendorUrl}`)],
  });

  return Response.json(result);
}
