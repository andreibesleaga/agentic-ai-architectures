/**
 * Entry point.
 *
 *   bun run src/index.ts                # default: compare all four
 *   bun run src/index.ts hierarchical   # run one archetype with a readable trace
 *   bun run src/index.ts consensus | roundrobin | blackboard | compare
 *
 * Offline by default (deterministic MockLlm); set OPENROUTER_API_KEY to run live.
 */
import { makeLlm } from "./llm.ts";
import { resetTrace, systemClock } from "./trace.ts";
import { MetricsCollector } from "./metrics.ts";
import { TICKETS } from "./tickets.ts";
import type { ArchetypeResult } from "./archetype.ts";
import { compare, ARCHETYPES, renderTable } from "./compare.ts";

function printRun(result: ArchetypeResult): void {
  console.log(`\n=== ${result.name} ===`);
  for (const r of result.resolutions) {
    console.log(
      `  ${r.ticketId}  [${r.category}/p${r.priority}]  by ${r.handledBy}\n` +
        `       ${r.draftReply}`,
    );
  }
  if (result.unclaimed.length > 0) {
    console.log(`  unclaimed: ${result.unclaimed.join(", ")}`);
  }
  console.log("");
  console.log(renderTable([result]));
}

async function main(): Promise<void> {
  const mode = (process.argv[2] ?? "compare").toLowerCase();
  resetTrace();

  if (mode === "compare") {
    const live = !!process.env.OPENROUTER_API_KEY;
    console.log(`archetype-arena — ${live ? "LIVE (OpenRouter)" : "offline (MockLlm)"}\n`);
    await compare(systemClock);
    return;
  }

  const spec = ARCHETYPES.find((a) => a.key === mode);
  if (!spec) {
    console.error(
      `Unknown mode "${mode}". Use one of: ${ARCHETYPES.map((a) => a.key).join(", ")}, compare.`,
    );
    process.exit(1);
  }

  const llm = makeLlm(spec.script());
  const metrics = new MetricsCollector(spec.name, systemClock);
  const result = await spec.run(llm, TICKETS, metrics);
  printRun(result);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
