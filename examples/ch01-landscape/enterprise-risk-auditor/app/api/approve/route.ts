import { createRiskGraph } from '@/lib/agent/graph';
import { VendorRiskState } from '@/lib/types';

export async function POST(req: Request) {
  const { state, approved } = (await req.json()) as {
    state: VendorRiskState;
    approved: boolean;
  };

  const graph = createRiskGraph();

  // Re-invoke the graph with the CISO's decision.
  // The graph resumes at approval_gate and routes to finalize or reject.
  const result = await graph.invoke({ ...state, approved });

  return Response.json(result);
}
