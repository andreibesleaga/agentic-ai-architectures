import { createRiskGraph } from '@/lib/agent/graph';

export async function POST(req: Request) {
  const { threadId, approved } = (await req.json()) as {
    threadId: string;
    approved: boolean;
  };

  const graph = createRiskGraph();
  const config = { configurable: { thread_id: threadId } };

  // REAL HITL resume: write the CISO's decision into the checkpointed state,
  // then continue from the interrupt after approval_gate. Only finalize/reject
  // run — research/compliance/analysis are NOT re-executed (no re-scrape,
  // no re-score).
  await graph.updateState(config, { approved });
  const result = await graph.invoke(null, config);

  return Response.json(result);
}
