/**
 * patterns-sampler entry point (ch03 §3.2–§3.4).
 *
 * Runs all eight pattern demos 01→08 in order, or a single one:
 *   bun run src/index.ts        # every demo
 *   bun run src/index.ts 06     # only the evaluator-optimizer demo
 *
 * Each demo builds its Llm via `makeLlm(module.script)` — offline MockLlm with
 * no key, live OpenRouter with `OPENROUTER_API_KEY` — then prints its trace.
 */
import type { Llm } from "./llm.ts";
import { makeLlm } from "./llm.ts";
import type { PatternResult, RunOpts } from "./patterns/common.ts";

import * as p01 from "./patterns/01-five-step-loop.ts";
import * as p02 from "./patterns/02-reflection.ts";
import * as p03 from "./patterns/03-tool-use.ts";
import * as p04 from "./patterns/04-planning-dag.ts";
import * as p05 from "./patterns/05-supervisor-team.ts";
import * as p06 from "./patterns/06-evaluator-optimizer.ts";
import * as p07 from "./patterns/07-dynamic-routing.ts";
import * as p08 from "./patterns/08-handoff-swarm.ts";

interface Demo {
  id: string;
  run(llm: Llm, opts?: RunOpts): Promise<PatternResult>;
  script: string[];
}

const DEMOS: Demo[] = [
  { id: "01", run: p01.run, script: p01.script },
  { id: "02", run: p02.run, script: p02.script },
  { id: "03", run: p03.run, script: p03.script },
  { id: "04", run: p04.run, script: p04.script },
  { id: "05", run: p05.run, script: p05.script },
  { id: "06", run: p06.run, script: p06.script },
  { id: "07", run: p07.run, script: p07.script },
  { id: "08", run: p08.run, script: p08.script },
];

async function runDemo(demo: Demo): Promise<void> {
  const llm = makeLlm(demo.script);
  const mode = llm.live ? "live" : "offline";
  console.log(`\n${"═".repeat(64)}`);
  // silent tracer: index.ts owns the printing so it can add headers.
  const result = await demo.run(llm, { silent: true });
  console.log(`${result.title}   [${mode}]`);
  console.log("─".repeat(64));
  for (const line of result.lines) {
    const idx = String(line.n).padStart(2, " ");
    const label = line.step.padEnd(18, " ");
    const body =
      line.detail === undefined
        ? ""
        : typeof line.detail === "string"
          ? line.detail
          : JSON.stringify(line.detail);
    console.log(`[${idx}] ${label}${body}`.trimEnd());
  }
  console.log(`▶ ${result.summary}  (${result.calls} LLM call(s))`);
}

async function main(): Promise<void> {
  const pick = process.argv[2];
  const demos = pick ? DEMOS.filter((d) => d.id === pick.padStart(2, "0")) : DEMOS;
  if (demos.length === 0) {
    console.error(`Unknown demo "${pick}". Valid: ${DEMOS.map((d) => d.id).join(", ")}`);
    process.exit(1);
  }
  for (const demo of demos) await runDemo(demo);
  console.log(`\n${"═".repeat(64)}`);
  console.log(`Done: ${demos.length} demo(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
