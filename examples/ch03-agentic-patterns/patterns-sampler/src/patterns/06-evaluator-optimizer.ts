/**
 * 06 · Evaluator-Optimizer (§3.4.1)
 *
 * Scenario: a tagline for "sparkling water for programmers." Stricter than
 * Reflection: the generator and evaluator are SEPARATE agents on DIFFERENT model
 * tiers in live mode (default `flash` generator vs cheap `flash-lite` evaluator).
 * The evaluator returns itemised rubric scores (≤ 8 words · mentions coding ·
 * has humor); threshold = 85. Two must-haves are wired in: oscillation detection
 * (two consecutive score drops → stop) and a best-draft fallback.
 *
 * Mock path: scores 60 → 78 → 90 (accept).
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Flow:  optimize(gen=models.default) ─draft─▶ evaluate(models.small) ─score─▶
 *        score ≥ THRESHOLD(85)? ─yes─▶ accept ; ─no─▶ notes loop back as feedback
 *        loop round ≤ MAX_ROUNDS(=5); cap/oscillation ─▶ bestAttempt(attempts)
 * State: attempts[{text,score}] · feedback · calls · stoppedOnOscillation
 * Decisions:
 *   score >= THRESHOLD (85)          → accept
 *   isOscillating (2 drops in a row) → stop, keep best
 *   round > MAX_ROUNDS (5)           → return bestAttempt
 */
import { type Llm, parseJson, models } from "../llm.ts";
import { z } from "zod";
import { type PatternResult, type RunOpts, runtime } from "./common.ts";

export interface Attempt {
  text: string;
  score: number;
}

const EvalSchema = z.object({
  score: z.number().min(0).max(100),
  rubric: z.object({
    concise: z.boolean(),
    mentionsCoding: z.boolean(),
    humor: z.boolean(),
  }),
  notes: z.string(),
});

export const THRESHOLD = 85;
export const MAX_ROUNDS = 5;

/** Two consecutive score drops (s[-3] > s[-2] > s[-1]) → oscillating. Pure. */
export function isOscillating(scores: number[]): boolean {
  const n = scores.length;
  if (n < 3) return false;
  return scores[n - 1]! < scores[n - 2]! && scores[n - 2]! < scores[n - 3]!;
}

/** Highest-scoring attempt (best-draft fallback). Pure. */
export function bestAttempt(attempts: Attempt[]): Attempt {
  if (attempts.length === 0) throw new Error("bestAttempt: none");
  return attempts.reduce((a, b) => (b.score > a.score ? b : a));
}

export const script: string[] = [
  "Refreshing sparkling water crafted for the modern software developer who writes code daily.", // gen1 (too long)
  '{"score":60,"rubric":{"concise":false,"mentionsCoding":true,"humor":false},"notes":"11 words; no humor"}',
  "Debug your thirst.", // gen2
  '{"score":78,"rubric":{"concise":true,"mentionsCoding":true,"humor":true},"notes":"punchy but coding link is thin"}',
  "Hydrate. Compile. Repeat.", // gen3
  '{"score":90,"rubric":{"concise":true,"mentionsCoding":true,"humor":true},"notes":"3 words, coding pun, playful"}',
];

const GEN_SYSTEM =
  "You are a punchy copywriter. Write ONE tagline for sparkling water aimed at programmers. Return plain text only.";
const EVAL_SYSTEM =
  "You are a strict tagline evaluator. Score 0-100 against the rubric: <= 8 words, mentions coding, has humor. " +
  'Reply ONLY JSON {"score":number,"rubric":{"concise":bool,"mentionsCoding":bool,"humor":bool},"notes":string}.';

export async function run(
  llm: Llm,
  opts?: RunOpts,
): Promise<
  PatternResult<{
    final: string;
    attempts: Attempt[];
    accepted: boolean;
    stoppedOnOscillation: boolean;
  }>
> {
  const { tracer } = runtime(opts);
  const attempts: Attempt[] = [];
  let feedback = "";
  let calls = 0;
  let stoppedOnOscillation = false;

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const genUser =
      "Product: sparkling water for programmers." +
      (feedback ? ` Improve on: ${feedback}` : "");
    const draft = (
      await llm.complete({ system: GEN_SYSTEM, user: genUser, model: models.default })
    ).text.trim();
    calls++;
    tracer.trace(`optimize r${round}`, draft);

    const evalRes = await llm.complete({
      system: EVAL_SYSTEM,
      user: `Tagline: ${draft}`,
      model: models.small,
      json: true,
    });
    calls++;
    const parsed = parseJson(EvalSchema, evalRes.text);
    if (!parsed.ok) {
      tracer.trace("eval.error", parsed.error);
      break;
    }
    attempts.push({ text: draft, score: parsed.value.score });
    tracer.trace(`evaluate r${round}`, { score: parsed.value.score, ...parsed.value.rubric });

    if (parsed.value.score >= THRESHOLD) {
      tracer.trace("accept", { score: parsed.value.score });
      return {
        title: "06 · Evaluator-Optimizer (§3.4.1)",
        summary: `accepted "${draft}" at round ${round} (score ${parsed.value.score})`,
        lines: tracer.lines,
        calls,
        data: { final: draft, attempts, accepted: true, stoppedOnOscillation: false },
      };
    }

    // oscillation: two consecutive score drops → stop, keep the best draft
    if (isOscillating(attempts.map((a) => a.score))) {
      stoppedOnOscillation = true;
      tracer.trace("oscillation", "two consecutive drops -> stop");
      break;
    }
    feedback = parsed.value.notes;
  }

  const best = bestAttempt(attempts);
  tracer.trace("best-draft", { score: best.score });
  return {
    title: "06 · Evaluator-Optimizer (§3.4.1)",
    summary: `returned best draft "${best.text}" (score ${best.score})`,
    lines: tracer.lines,
    calls,
    data: { final: best.text, attempts, accepted: false, stoppedOnOscillation },
  };
}
