// Ch7 §7.11 — Validation Reasoning Loop.
// Five primitives the snippet exposes:
//   1. System-1 hypothesis generation (the proposer)
//   2. System-2 constraint validation (Soft Symbolic Control, §7.6.2)
//   3. Meta-cognitive scoring (the §7.8 step-4 gate)
//   4. Async tool execution with per-step error capture
//   5. Reflection persistence into the Ch6 Experience Buffer

import { z } from "zod";
import type { ExperienceBuffer } from "./buffer.ts";

// 1. Typed schemas for plan and step.
export const StepSchema = z.object({
  id: z.string(),
  tool: z.string(),
  args: z.record(z.string(), z.unknown()),
  evidence: z.array(z.string()).min(1, "every step must cite evidence"),
});
export type Step = z.infer<typeof StepSchema>;

export const PlanSchema = z.object({ steps: z.array(StepSchema).min(1) });
export type Plan = z.infer<typeof PlanSchema>;

export type Rejection = { reason: string; offendingStepId?: string };

// 2. The constraint validator (Soft Symbolic Control, §7.6.2).
//    Returns null if the plan passes; a Rejection if any rule fires.
export function validate(plan: Plan, recent: Set<string>): Rejection | null {
  let inProgress = 0;
  for (const s of plan.steps) {
    if (s.evidence.length === 0) {
      return { reason: "missing-evidence", offendingStepId: s.id };
    }
    const sig = `${s.tool}:${JSON.stringify(s.args)}`;
    if (recent.has(sig)) {
      return { reason: "redundant-tool-call", offendingStepId: s.id };
    }
    if (s.tool === "execute" && ++inProgress > 1) {
      return { reason: "mutual-exclusion-violated", offendingStepId: s.id };
    }
  }
  return null;
}

// 3. Meta-cognitive score: penalise plans that skip required validation steps.
export function score(plan: Plan, required: string[]): number {
  if (required.length === 0) return 1;
  const tools = new Set(plan.steps.map((s) => s.tool));
  const covered = required.filter((r) => tools.has(r)).length;
  return covered / required.length;
}

export type LoopContext = {
  propose: (goal: string, prior?: Rejection) => Promise<unknown>;
  dispatch: (s: Step) => Promise<unknown>;
  buffer: ExperienceBuffer;
  required: string[];
  maxIter?: number;
  scoreThreshold?: number;
};

export type LoopResult =
  | { ok: true; plan: Plan; results: unknown[]; iterations: number }
  | { ok: false; error: unknown; partial?: unknown[]; iterations: number };

// 4. The loop itself: §7.8 flow — propose → validate → score → execute → reflect.
export async function runReasoningLoop(goal: string, ctx: LoopContext): Promise<LoopResult> {
  const recent = new Set<string>();
  const maxIter = ctx.maxIter ?? 5;
  const threshold = ctx.scoreThreshold ?? 0.66;
  let prior: Rejection | undefined;

  for (let i = 0; i < maxIter; i++) {
    const candidate = await ctx.propose(goal, prior);

    // 4a. Schema gate.
    const parsed = PlanSchema.safeParse(candidate);
    if (!parsed.success) {
      prior = { reason: "schema-invalid" };
      continue;
    }
    const plan = parsed.data;

    // 4b. Soft symbolic constraint gate.
    const rejection = validate(plan, recent);
    if (rejection) {
      prior = rejection;
      continue;
    }

    // 4c. Meta-cognitive score gate.
    if (score(plan, ctx.required) < threshold) {
      prior = { reason: "meta-cognitive-score-too-low" };
      continue;
    }

    // 4d. Validated — execute step-by-step.
    const results: unknown[] = [];
    for (const s of plan.steps) {
      const sig = `${s.tool}:${JSON.stringify(s.args)}`;
      try {
        const r = await ctx.dispatch(s);
        recent.add(sig);
        results.push(r);
      } catch (err) {
        // 4e. Reflection on tool failure — write into Ch 6 buffer.
        ctx.buffer.add({
          id: `step-fail:${s.id}:${Date.now()}`,
          state: { goal, plan },
          action: s.tool,
          reward: -1,
          outcome: "failure",
          reflection: `step ${s.id} failed: ${String(err)}`,
          priority: 1.0,
          ts: Date.now(),
        });
        return { ok: false, error: err, partial: results, iterations: i + 1 };
      }
    }
    return { ok: true, plan, results, iterations: i + 1 };
  }

  // 4f. Iteration ceiling exhausted — also write a reflection.
  ctx.buffer.add({
    id: `loop-exhausted:${Date.now()}`,
    state: { goal },
    action: "loop",
    reward: -1,
    outcome: "failure",
    reflection: `exhausted ${maxIter} iterations; last rejection: ${prior?.reason ?? "unknown"}`,
    priority: 0.8,
    ts: Date.now(),
  });
  return { ok: false, error: prior, iterations: maxIter };
}
