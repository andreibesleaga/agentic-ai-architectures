/**
 * 04 · Planning / plan-as-DAG (§3.3.3)
 *
 * Scenario: a one-page Lisbon trip brief. A planner LLM emits steps with deps —
 * A flights, B hotel, C weather (all independent) → D itinerary (deps A,B,C). A
 * ready-set scheduler runs the independent branch in parallel (`Promise.all`).
 * C returns a storm warning, so `shouldReplan` fires and the planner swaps the
 * outdoor day for museums — exactly ONE replan round, then the plan completes.
 * The lesson: run independent work concurrently, but don't cling to a stale plan.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Flow:  plan() ─DAG─▶ readySet(steps,done) ─▶ Promise.all(act) ─obs─▶ done
 *        obs=/storm/i && replans===0 ─▶ plan() once ─▶ recompute ready set
 *        loop while done.size < steps.length
 * State: steps[{id,deps,kind}] · done Map<id,obs> · order[] · replans · llmCalls
 * Decisions:
 *   readySet empty              → break (dependency deadlock guard)
 *   shouldReplan && replans===0 → replan once, break to recompute ready
 *   done.size === steps.length  → finish
 */
import { type Llm, parseJson } from "../llm.ts";
import { z } from "zod";
import { type PatternResult, type RunOpts, runtime } from "./common.ts";

export type StepKind =
  | "flights"
  | "hotel"
  | "weather"
  | "itinerary-outdoor"
  | "itinerary-museum";

export interface PlanStep {
  id: string;
  deps: string[];
  kind: StepKind;
}

const PlanSchema = z.object({
  steps: z.array(
    z.object({
      id: z.string(),
      deps: z.array(z.string()),
      kind: z.enum([
        "flights",
        "hotel",
        "weather",
        "itinerary-outdoor",
        "itinerary-museum",
      ]),
    }),
  ),
});

/** Simulated data sources — deterministic, no LLM. C injects a storm. */
export function act(kind: StepKind): string {
  switch (kind) {
    case "flights":
      return "TAP TP1234, 320 EUR round-trip";
    case "hotel":
      return "Hotel Baixa, 95 EUR/night";
    case "weather":
      return "STORM warning: heavy rain Tuesday";
    case "itinerary-outdoor":
      return "Belem riverside walk + Sao Jorge viewpoints (outdoor)";
    case "itinerary-museum":
      return "Gulbenkian + National Tile Museum (indoor)";
  }
}

/** Steps whose deps are all satisfied and which have not run yet. Pure. */
export function readySet(
  steps: PlanStep[],
  done: { has(id: string): boolean },
): PlanStep[] {
  return steps.filter((s) => !done.has(s.id) && s.deps.every((d) => done.has(d)));
}

/** A surprising observation that invalidates the current plan. Pure. */
export function shouldReplan(obs: string): boolean {
  return /storm/i.test(obs);
}

export const script: string[] = [
  // initial plan: outdoor itinerary depends on A,B,C
  '{"steps":[{"id":"A","deps":[],"kind":"flights"},{"id":"B","deps":[],"kind":"hotel"},{"id":"C","deps":[],"kind":"weather"},{"id":"D","deps":["A","B","C"],"kind":"itinerary-outdoor"}]}',
  // replan after the storm: swap the outdoor day for museums
  '{"steps":[{"id":"A","deps":[],"kind":"flights"},{"id":"B","deps":[],"kind":"hotel"},{"id":"C","deps":[],"kind":"weather"},{"id":"D","deps":["A","B","C"],"kind":"itinerary-museum"}]}',
];

const PLANNER_SYSTEM =
  "You are a trip planner. Emit a DAG of steps as JSON " +
  '{"steps":[{"id,deps,kind}]}. kinds: flights, hotel, weather, itinerary-outdoor, itinerary-museum. ' +
  "The itinerary depends on flights, hotel and weather. If the weather is bad, prefer an indoor (museum) itinerary.";

async function plan(llm: Llm, user: string): Promise<PlanStep[]> {
  const res = await llm.complete({ system: PLANNER_SYSTEM, user, json: true });
  const parsed = parseJson(PlanSchema, res.text);
  if (!parsed.ok) throw new Error(`planner returned bad plan: ${parsed.error}`);
  return parsed.value.steps;
}

export async function run(
  llm: Llm,
  opts?: RunOpts,
): Promise<
  PatternResult<{ order: string[]; replans: number; done: Record<string, string> }>
> {
  const { tracer } = runtime(opts);
  let steps = await plan(llm, "Plan a 1-page Lisbon trip brief.");
  tracer.trace("plan", steps.map((s) => `${s.id}(${s.kind})`).join(", "));

  const done = new Map<string, string>();
  const order: string[] = [];
  let replans = 0;
  let llmCalls = 1;

  while (done.size < steps.length) {
    const ready = readySet(steps, done);
    if (ready.length === 0) break; // dependency deadlock guard
    tracer.trace("schedule", { ready: ready.map((s) => s.id) });

    const results = await Promise.all(
      ready.map(async (s) => [s, act(s.kind)] as const),
    );

    let replanned = false;
    for (const [s, obs] of results) {
      done.set(s.id, obs);
      order.push(s.id);
      tracer.trace(`run ${s.id}`, obs);

      // replan once: a storm invalidates the outdoor plan; don't cling to it
      if (shouldReplan(obs) && replans === 0) {
        replans += 1;
        replanned = true;
        tracer.trace("replan", "storm detected -> revise itinerary");
        steps = await plan(
          llm,
          `Observed: ${obs}. Revise the itinerary step to be indoor. Keep A,B,C as done.`,
        );
        llmCalls += 1;
        break; // recompute ready set against the revised plan
      }
    }
    if (replanned) continue;
  }

  return {
    title: "04 · Planning / plan-as-DAG (§3.3.3)",
    summary: `completed ${order.length} steps with ${replans} replan(s)`,
    lines: tracer.lines,
    calls: llmCalls,
    data: { order, replans, done: Object.fromEntries(done) },
  };
}
