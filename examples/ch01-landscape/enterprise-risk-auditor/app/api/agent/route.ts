import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { createRiskGraph } from '@/lib/agent/graph';
import { getCheckpointer } from '@/lib/agent/checkpointer';
import { HumanMessage } from '@langchain/core/messages';

const RequestSchema = z.object({
  vendorUrl: z.string().trim().min(1, 'vendorUrl is required'),
});

export async function POST(req: Request) {
  try {
    const parsed = RequestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return Response.json(
        { status: 'error' as const, error: 'Invalid request: a non-empty "vendorUrl" is required.' },
        { status: 400 }
      );
    }
    const { vendorUrl } = parsed.data;

    // Each audit gets its own thread_id; the checkpointer persists the state so
    // /api/approve can resume it. The graph interrupts after the approval gate.
    const threadId = randomUUID();
    const graph = createRiskGraph(getCheckpointer());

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
  } catch (err) {
    console.error('[api/agent] audit failed:', err);
    return Response.json(
      {
        status: 'error' as const,
        error: err instanceof Error ? err.message : 'Vendor audit failed.',
      },
      { status: 500 }
    );
  }
}
