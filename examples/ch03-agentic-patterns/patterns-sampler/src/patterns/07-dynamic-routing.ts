/**
 * 07 · Dynamic Routing (§3.4.2)
 *
 * Scenario: a batch of three tasks of different difficulty — "2+2?" (trivial),
 * "summarise this paragraph" (standard), "prove √2 is irrational" (hard). A
 * cheap classifier LLM labels each task's difficulty as JSON; a route map sends
 * trivial→flash-lite, standard→flash, hard→gemini-2.5-pro; each task then runs
 * on its routed model. A per-task table reports difficulty, model, latency
 * (measured with an INJECTED clock) and a token estimate — making the "the
 * router must be faster than it saves" point concrete.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Flow:  for task in TASKS: classifier(models.small) ─difficulty─▶
 *        routeFor(difficulty) ─model─▶ solver(model), timed by injected clock
 * State: rows[{task,difficulty,model,latencyMs,tokens}]
 * Route: trivial→models.small · standard→models.default · hard→models.frontier
 * Decisions:
 *   classifier parseJson fail → throw
 *   no loop branch: exactly one classify + one solve per task
 */
import { type Llm, parseJson, models } from "../llm.ts";
import { z } from "zod";
import { type PatternResult, type RunOpts, runtime } from "./common.ts";

export type Difficulty = "trivial" | "standard" | "hard";

const ClassSchema = z.object({ difficulty: z.enum(["trivial", "standard", "hard"]) });

/** The static route map: difficulty → model tier. Pure. */
export function routeFor(difficulty: Difficulty): string {
  switch (difficulty) {
    case "trivial":
      return models.small;
    case "standard":
      return models.default;
    case "hard":
      return models.frontier;
  }
}

export interface Row {
  task: string;
  difficulty: Difficulty;
  model: string;
  latencyMs: number;
  tokens: number;
}

const TASKS = [
  "2+2?",
  "Summarise this paragraph: quality in agentic systems lives in the workflow around the model, not the model alone.",
  "Prove that the square root of 2 is irrational.",
];

export const script: string[] = [
  '{"difficulty":"trivial"}',
  "4",
  '{"difficulty":"standard"}',
  "Agentic quality comes from the workflow around the model, not the model by itself.",
  '{"difficulty":"hard"}',
  "Assume sqrt2 = a/b in lowest terms; then a^2 = 2b^2, so a is even (a=2k); then b^2 = 2k^2, so b is even too — contradicting lowest terms. Hence sqrt2 is irrational.",
];

const CLASSIFIER_SYSTEM =
  'You are a fast difficulty classifier. Reply ONLY JSON {"difficulty":"trivial|standard|hard"}.';
const SOLVER_SYSTEM = "Answer the task as directly as possible.";

export async function run(
  llm: Llm,
  opts?: RunOpts,
): Promise<PatternResult<{ rows: Row[] }>> {
  const { tracer, clock } = runtime(opts);
  const rows: Row[] = [];
  let calls = 0;

  for (const task of TASKS) {
    // cheap classifier at the door
    const cls = await llm.complete({
      system: CLASSIFIER_SYSTEM,
      user: task,
      model: models.small,
      json: true,
    });
    calls++;
    const parsed = parseJson(ClassSchema, cls.text);
    if (!parsed.ok) throw new Error(`classifier: ${parsed.error}`);
    const difficulty = parsed.value.difficulty;
    const model = routeFor(difficulty);
    tracer.trace("route", { task: task.slice(0, 24), difficulty, model });

    // run on the routed model, timing with the injected clock
    const t0 = clock.now();
    const ans = await llm.complete({ system: SOLVER_SYSTEM, user: task, model });
    const t1 = clock.now();
    calls++;
    const tokens = ans.usage.promptTokens + ans.usage.completionTokens;
    const latencyMs = Math.round((t1 - t0) * 100) / 100; // stable under FakeClock (=10)
    rows.push({ task, difficulty, model, latencyMs, tokens });
    tracer.trace("answer", { model, latencyMs, tokens, text: ans.text.slice(0, 40) });
  }

  // print the batch report table
  tracer.trace("report", "difficulty | model | latencyMs | tokens");
  for (const r of rows) {
    tracer.trace("row", `${r.difficulty.padEnd(8)} | ${r.model} | ${r.latencyMs} | ${r.tokens}`);
  }

  return {
    title: "07 · Dynamic Routing (§3.4.2)",
    summary: `routed ${rows.length} tasks across ${new Set(rows.map((r) => r.model)).size} model tiers`,
    lines: tracer.lines,
    calls,
    data: { rows },
  };
}
