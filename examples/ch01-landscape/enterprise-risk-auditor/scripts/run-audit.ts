// scripts/run-audit.ts
//
// Keyless CLI demo of the enterprise-risk-auditor pipeline. With no API keys in
// the environment, the auditor and scorer services use their deterministic
// offline fallbacks, so this runs end-to-end out of the box:
//
//   npm run audit:demo -- https://acme-vendor.example
//
// It also demonstrates the real HITL resume: the graph interrupts after the
// approval gate, and we resume from the saved checkpoint with an approval —
// research/compliance/analysis do NOT re-run.
import { MemorySaver } from '@langchain/langgraph';
import { HumanMessage } from '@langchain/core/messages';
import { createRiskGraph } from '../lib/agent/graph';
import type { VendorRiskState } from '../lib/types';

function lastMessageText(state: VendorRiskState): string {
  const last = state.messages.at(-1);
  const content = last?.content;
  return typeof content === 'string' ? content : JSON.stringify(content);
}

async function main() {
  const vendorUrl = process.argv[2] ?? 'https://acme-vendor.example';
  const offline = !process.env.OPENAI_API_KEY || !process.env.FIRECRAWL_API_KEY || !process.env.TAVILY_API_KEY;

  console.log('=== Enterprise Vendor Risk Auditor (CLI demo) ===');
  console.log(`Vendor: ${vendorUrl}`);
  console.log(`Mode:   ${offline ? 'offline (keyless fallback)' : 'live (API keys detected)'}\n`);

  const checkpointer = new MemorySaver();
  const graph = createRiskGraph(checkpointer);
  const config = { configurable: { thread_id: `cli-${Date.now()}` } };

  // Phase 1 — run the audit; the graph interrupts after the approval gate.
  const audited = (await graph.invoke(
    {
      vendorUrl,
      vendorName: '',
      complianceGaps: [],
      riskScore: 0,
      status: 'scanning' as const,
      messages: [new HumanMessage(`Begin vendor risk audit for: ${vendorUrl}`)],
    },
    config
  )) as unknown as VendorRiskState;

  console.log('--- Audit result (awaiting approval) ---');
  console.log(`Status:      ${audited.status}`);
  console.log(`Risk score:  ${audited.riskScore}/100`);
  console.log(`Gaps (${audited.complianceGaps.length}):`);
  for (const gap of audited.complianceGaps) console.log(`  - ${gap}`);
  console.log(`Last message: ${lastMessageText(audited)}\n`);

  // Phase 2 — resume from the checkpoint with the CISO's approval. Only
  // finalize runs; nothing above the approval gate is re-executed.
  await graph.updateState(config, { approved: true });
  const finalState = (await graph.invoke(null, config)) as unknown as VendorRiskState;

  console.log('--- Final result (after CISO approval) ---');
  console.log(`Status:       ${finalState.status}`);
  console.log(`Risk score:   ${finalState.riskScore}/100`);
  console.log(`Total messages: ${finalState.messages.length}`);
  console.log(`Last message: ${lastMessageText(finalState)}`);

  if (finalState.status !== 'complete') {
    console.error(`\nUnexpected terminal status: ${finalState.status}`);
    process.exit(1);
  }
  console.log('\nDemo pipeline completed successfully.');
}

main().catch((err) => {
  console.error('CLI demo failed:', err);
  process.exit(1);
});
