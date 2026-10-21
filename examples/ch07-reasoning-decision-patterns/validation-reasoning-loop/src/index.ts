// CLI demo: runs the validation reasoning loop end-to-end.
// Shows the loop rejecting two plans and accepting the third, then executing each
// step and printing the per-step trace. Failures go into the Ch6 Experience Buffer.

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExperienceBuffer } from "./buffer.ts";
import { runReasoningLoop } from "./loop.ts";
import { makeLlmProposer, makeScriptedProposer } from "./propose.ts";
import { dispatch, REQUIRED_TOOLS } from "./tools.ts";

const goal = process.argv[2] ?? "Draft a one-paragraph briefing about the Vienna Convention.";

const dir = mkdtempSync(join(tmpdir(), "ch07-loop-"));
const buffer = new ExperienceBuffer(64, join(dir, "buffer.json"));

const useLLM = Boolean(process.env.OPENROUTER_API_KEY);
console.log(`\nValidation Reasoning Loop — proposer: ${useLLM ? "OpenRouter LLM" : "scripted (no API key)"}\n`);
console.log(`Goal: ${goal}\n`);

const result = await runReasoningLoop(goal, {
  propose: useLLM ? makeLlmProposer() : makeScriptedProposer(),
  dispatch,
  buffer,
  required: [...REQUIRED_TOOLS],
});

console.log(`Loop iterations: ${result.iterations}`);
if (result.ok) {
  console.log(`Plan accepted (${result.plan.steps.length} steps):`);
  for (const [i, s] of result.plan.steps.entries()) {
    console.log(`  ${i + 1}. ${s.tool}(${JSON.stringify(s.args)}) — evidence: ${s.evidence.join(", ")}`);
    console.log(`     result: ${JSON.stringify(result.results[i])}`);
  }
} else {
  console.log(`Loop failed: ${JSON.stringify(result.error)}`);
}

console.log(`\nExperience Buffer reflections written (${buffer.size()}):`);
for (const e of buffer.list()) {
  console.log(`  • ${e.outcome} priority=${e.priority.toFixed(2)} — ${e.reflection ?? "(no reflection)"}`);
}
