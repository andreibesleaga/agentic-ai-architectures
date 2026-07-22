import { z } from 'zod';
import { createRiskGraph } from '@/lib/agent/graph';
import { getCheckpointer } from '@/lib/agent/checkpointer';

const RequestSchema = z.object({
  threadId: z.string().min(1, 'threadId is required'),
  approved: z.boolean(),
});

export async function POST(req: Request) {
  try {
    const parsed = RequestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return Response.json(
        {
          status: 'error' as const,
          error: 'Invalid request: "threadId" (string) and "approved" (boolean) are required.',
        },
        { status: 400 }
      );
    }
    const { threadId, approved } = parsed.data;

    const config = { configurable: { thread_id: threadId } };
    const graph = createRiskGraph(getCheckpointer());

    // Real HITL resume: restore the audited state from the checkpoint saved at
    // the approval gate. If the thread is unknown/expired there is nothing to
    // resume — the audit must be re-run.
    const snapshot = await graph.getState(config);
    if (!snapshot?.values || Object.keys(snapshot.values).length === 0) {
      return Response.json(
        { status: 'error' as const, error: 'Unknown or expired audit thread. Please re-run the audit.' },
        { status: 404 }
      );
    }

    // Inject the CISO's decision and resume. Because the graph interrupted after
    // the approval gate, only finalize/reject execute — research, compliance and
    // analysis are NOT re-run (no re-scraping, no re-scoring).
    await graph.updateState(config, { approved });
    const result = await graph.invoke(null, config);

    return Response.json({ ...result, threadId });
  } catch (err) {
    console.error('[api/approve] resume failed:', err);
    return Response.json(
      {
        status: 'error' as const,
        error: err instanceof Error ? err.message : 'Approval resume failed.',
      },
      { status: 500 }
    );
  }
}
