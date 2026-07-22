/**
 * 02 · Reflection (§3.3.1)
 *
 * Scenario: write a 2-sentence product blurb for a TypeScript ORM. A generator
 * drafts; a critic (same model, second hat) scores it as JSON {score, notes}
 * against an itemised 3-point rubric (mentions type-safety · ≤ 40 words · no
 * clichés from a blocklist). Loop cap = 3 passes; if the cap is hit without
 * crossing the threshold, fall back to the best-of-N draft.
 *
 * Mock path: draft₁ → score 55 + notes → draft₂ → score 92 → return draft₂.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Flow:  task ─▶ generate() ─draft─▶ critic() ─score─▶ score ≥ THRESHOLD(85)?
 *        ├─ yes ─▶ return this pass's draft
 *        └─ no  ─▶ notes feed back as critique ─▶ loop (pass ≤ MAX_PASSES=3)
 *                 cap hit ─▶ bestOf(drafts)
 * State: drafts[{text,score}]  ·  critique  ·  calls
 * Decisions:
 *   score >= THRESHOLD (85) → accept, return draft
 *   critic parseJson fail   → break loop
 *   pass > MAX_PASSES (3)    → fall back to bestOf(drafts)
 */
import { type Llm, parseJson } from "../llm.ts";
import { z } from "zod";
import { type PatternResult, type RunOpts, runtime } from "./common.ts";

export interface Draft {
  text: string;
  score: number;
}

const CritiqueSchema = z.object({
  score: z.number().min(0).max(100),
  notes: z.string(),
});

export const THRESHOLD = 85;
export const MAX_PASSES = 3;
export const CLICHES = ["game-changer", "cutting-edge", "revolutionary", "seamless", "buttery-smooth"];

/** best-of-N fallback: the highest-scoring draft seen. Pure. */
export function bestOf(drafts: Draft[]): Draft {
  if (drafts.length === 0) throw new Error("bestOf: no drafts");
  return drafts.reduce((a, b) => (b.score > a.score ? b : a));
}

export const script: string[] = [
  // draft₁ — too long, contains a cliché
  "Our seamless TypeScript ORM is a game-changer that revolutionises data access for teams building ambitious applications at scale everywhere.",
  // critic₁
  '{"score":55,"notes":"over 40 words; uses clichés (seamless, game-changer); does not name type-safety"}',
  // draft₂ — tight, type-safe, no clichés
  "A type-safe TypeScript ORM with fully inferred queries. Catch schema mistakes at compile time, not in production.",
  // critic₂
  '{"score":92,"notes":"mentions type-safety, 20 words, no clichés"}',
];

const GEN_SYSTEM =
  "You write concise developer marketing copy. Write a 2-sentence product blurb. Return plain text only.";
const CRITIC_SYSTEM =
  "You are a strict copy critic. Score the blurb 0-100 against this rubric: " +
  "(1) explicitly mentions type-safety, (2) at most 40 words, (3) none of these clichés: " +
  `${CLICHES.join(", ")}. Reply ONLY JSON {"score":number,"notes":string}.`;

export async function run(
  llm: Llm,
  opts?: RunOpts,
): Promise<PatternResult<{ final: string; drafts: Draft[]; hitThreshold: boolean }>> {
  const { tracer } = runtime(opts);
  const task = "Write a 2-sentence blurb for a new type-safe TypeScript ORM.";
  const drafts: Draft[] = [];
  let critique = "";
  let calls = 0;

  for (let pass = 1; pass <= MAX_PASSES; pass++) {
    const genUser =
      `Task: ${task}\n` +
      (critique ? `Fix these problems from the last draft: ${critique}` : "First draft.");
    const draft = (await llm.complete({ system: GEN_SYSTEM, user: genUser })).text.trim();
    calls++;
    tracer.trace(`generate p${pass}`, draft);

    const crit = await llm.complete({
      system: CRITIC_SYSTEM,
      user: `Blurb: ${draft}`,
      json: true,
    });
    calls++;
    const parsed = parseJson(CritiqueSchema, crit.text);
    if (!parsed.ok) {
      tracer.trace("critic.error", parsed.error);
      break;
    }
    drafts.push({ text: draft, score: parsed.value.score });
    tracer.trace(`critique p${pass}`, parsed.value);

    if (parsed.value.score >= THRESHOLD) {
      tracer.trace("accept", { score: parsed.value.score });
      return {
        title: "02 · Reflection (§3.3.1)",
        summary: `accepted at pass ${pass}, score ${parsed.value.score}`,
        lines: tracer.lines,
        calls,
        data: { final: draft, drafts, hitThreshold: true },
      };
    }
    critique = parsed.value.notes;
  }

  const best = bestOf(drafts);
  tracer.trace("best-of-N", { score: best.score });
  return {
    title: "02 · Reflection (§3.3.1)",
    summary: `cap hit; returned best-of-N (score ${best.score})`,
    lines: tracer.lines,
    calls,
    data: { final: best.text, drafts, hitThreshold: false },
  };
}
