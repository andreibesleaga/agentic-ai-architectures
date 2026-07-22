/**
 * 01 · Five-Step Loop (§3.2.1)
 *
 * Scenario: a robot vacuum in a 1-D corridor of 5 cells. Cells 1 and 3 are
 * dirty; the robot starts at cell 0. Every turn runs the full cycle:
 *   scan  → local view + position
 *   think → the LLM picks ONE action from {left,right,clean,done} as JSON
 *   act   → mutate the environment
 *   learn → append {action, outcome} to memory, fed into the next prompt
 * The loop ends when `isDone()` sees no dirty cells. Skip "learn" and the agent
 * would keep repeating its mistakes — the whole point of the pattern.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Flow:  scan(env) ─view─▶ llm.complete ─JSON─▶ applyAction(env) ─▶ learn(mem)
 *        └─ loop while !isDone(env) && iterations < maxIterations (=10) ─┘
 * State: env{ pos, dirty[bool] }  ·  memory[string]  ·  iterations
 * Decisions:
 *   !isDone(env) && iterations<10 → keep looping (else clean, or timeout)
 *   parseJson fail                → break (stop loudly, don't loop on junk)
 *   action==="done"               → break
 */
import { type Llm, parseJson } from "../llm.ts";
import { z } from "zod";
import { type PatternResult, type RunOpts, runtime } from "./common.ts";

export type Action = "left" | "right" | "clean" | "done";

export interface Env {
  pos: number;
  dirty: boolean[]; // dirty[i] === true → cell i needs cleaning
}

const ActionSchema = z.object({
  action: z.enum(["left", "right", "clean", "done"]),
});

/** Local, egocentric view the agent scans each turn. */
export function scan(env: Env): { pos: number; hereDirty: boolean; size: number } {
  return { pos: env.pos, hereDirty: env.dirty[env.pos] === true, size: env.dirty.length };
}

/** No dirty cell remains. */
export function isDone(env: Env): boolean {
  return !env.dirty.some(Boolean);
}

/** Apply one action, returning a short outcome string for memory. (Pure-ish: mutates env.) */
export function applyAction(env: Env, action: Action): string {
  switch (action) {
    case "left":
      env.pos = Math.max(0, env.pos - 1);
      return `moved to ${env.pos}`;
    case "right":
      env.pos = Math.min(env.dirty.length - 1, env.pos + 1);
      return `moved to ${env.pos}`;
    case "clean":
      if (env.dirty[env.pos]) {
        env.dirty[env.pos] = false;
        return `cleaned ${env.pos}`;
      }
      return `nothing to clean at ${env.pos}`;
    case "done":
      return "declared done";
  }
}

/**
 * Five-action optimal traversal: right, clean, right, right, clean.
 * The environment check (`isDone`) ends the loop after the last clean —
 * the agent never needs to *say* "done"; that action exists for live models.
 */
export const script: string[] = [
  '{"action":"right"}',
  '{"action":"clean"}',
  '{"action":"right"}',
  '{"action":"right"}',
  '{"action":"clean"}',
];

const SYSTEM =
  "You control a 1-D robot vacuum. Reply ONLY with JSON {\"action\":\"left|right|clean|done\"}. " +
  "Clean dirty cells; say done when the corridor is clean.";

export async function run(
  llm: Llm,
  opts?: RunOpts,
): Promise<PatternResult<{ env: Env; iterations: number; clean: boolean }>> {
  const { tracer } = runtime(opts);
  const env: Env = { pos: 0, dirty: [false, true, false, true, false] };
  const memory: string[] = [];
  const maxIterations = 10;
  let iterations = 0;

  while (!isDone(env) && iterations < maxIterations) {
    iterations += 1;
    const view = scan(env);
    tracer.trace("scan", view);

    const user =
      `View: ${JSON.stringify(view)}\n` +
      `Memory: ${memory.length ? memory.join(" | ") : "(empty)"}`;
    const res = await llm.complete({ system: SYSTEM, user, json: true });
    const parsed = parseJson(ActionSchema, res.text);
    if (!parsed.ok) {
      tracer.trace("think.error", parsed.error);
      break; // digital common sense: stop loudly rather than loop on junk
    }
    const action = parsed.value.action;
    tracer.trace("think", { action });

    const outcome = applyAction(env, action);
    tracer.trace("act", outcome);

    memory.push(`${action}→${outcome}`); // learn
    tracer.trace("learn", { remembered: memory.length });

    if (action === "done") break;
  }

  const clean = isDone(env);
  return {
    title: "01 · Five-Step Loop (§3.2.1)",
    summary: `corridor ${clean ? "clean" : "still dirty"} after ${iterations} turn(s)`,
    lines: tracer.lines,
    calls: iterations,
    data: { env, iterations, clean },
  };
}
