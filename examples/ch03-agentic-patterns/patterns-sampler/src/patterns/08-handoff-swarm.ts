/**
 * 08 · Handoff / Swarm (§3.4.3)
 *
 * Scenario: three scripted user turns that cross domains — a pricing question
 * (sales) → "the SDK throws E401" (tech) → "refund my last invoice" (billing).
 * Multi-agent with no boss: whoever holds the chat answers, and hands off when
 * the topic moves. Each specialist returns {reply, handoff?} JSON; a shared
 * `state` (summary + customer tier) travels with the handoff; handoffs are
 * ANNOUNCED in the reply; and a ping-pong guard blocks handing back to an agent
 * visited in the previous two turns (billing's attempt to bounce back to tech is
 * blocked here).
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Flow:  for turn in USER_TURNS: active agent ─{reply,handoff?}─▶
 *        handoff? && canHandoff ─▶ switch active, answer same turn (hop < 4)
 *        else the reply stands
 * State: State{tier,summary} travels with the handoff · visited[] (guard
 *        window = last 2) · handledBy[] · successfulHandoffs · blockedHandoffs
 * Decisions:
 *   handoff set && canHandoff(target,visited) → switch active, continue
 *   target in visited.slice(-2)               → blocked (ping-pong guard)
 *   no handoff                                → handledBy.push, break
 */
import { type Llm, parseJson } from "../llm.ts";
import { z } from "zod";
import { type PatternResult, type RunOpts, runtime } from "./common.ts";

export type AgentId = "sales" | "tech" | "billing";

const ReplySchema = z.object({
  reply: z.string(),
  handoff: z.enum(["sales", "tech", "billing"]).optional(),
});

export interface State {
  tier: string;
  summary: string;
}

const AGENTS: Record<AgentId, string> = {
  sales:
    "You are a SALES agent. Answer pricing/plan questions. If the topic is a technical bug or a billing/refund, " +
    'announce a handoff. Reply ONLY JSON {"reply":string,"handoff"?:"sales|tech|billing"}.',
  tech:
    "You are a TECH-SUPPORT agent. Answer SDK/error questions. If the topic is pricing or billing/refund, " +
    'announce a handoff. Reply ONLY JSON {"reply":string,"handoff"?:"sales|tech|billing"}.',
  billing:
    "You are a BILLING agent. Handle invoices/refunds. Reply ONLY JSON " +
    '{"reply":string,"handoff"?:"sales|tech|billing"}.',
};

/** Ping-pong guard: block handing to an agent seen in the last 2 spoken turns. Pure. */
export function canHandoff(target: AgentId, visited: AgentId[]): boolean {
  return !visited.slice(-2).includes(target);
}

export const script: string[] = [
  // turn 1 — sales answers pricing directly
  '{"reply":"Our Pro plan is $49/mo with unlimited projects and priority support."}',
  // turn 2 — sales recognises a bug, announces handoff to tech
  '{"reply":"That is an SDK auth error, not a sales matter — handing you to our tech specialist.","handoff":"tech"}',
  // turn 2 — tech answers
  '{"reply":"E401 means an invalid or expired API key. Rotate it under Settings > API and retry."}',
  // turn 3 — tech announces handoff to billing
  '{"reply":"Refunds are handled by billing — passing you over with your account context.","handoff":"billing"}',
  // turn 3 — billing answers, but tries to bounce back to tech (blocked by the guard)
  '{"reply":"Done — your last invoice has been refunded to the original payment method.","handoff":"tech"}',
];

const USER_TURNS = [
  "How much is your Pro plan?",
  "Your SDK throws E401 on every request now.",
  "Please refund my last invoice.",
];

export async function run(
  llm: Llm,
  opts?: RunOpts,
): Promise<
  PatternResult<{
    handledBy: AgentId[];
    successfulHandoffs: number;
    blockedHandoffs: number;
  }>
> {
  const { tracer } = runtime(opts);
  const state: State = { tier: "pro", summary: "" };
  let active: AgentId = "sales";
  const visited: AgentId[] = [];
  const handledBy: AgentId[] = [];
  let successfulHandoffs = 0;
  let blockedHandoffs = 0;
  let calls = 0;

  for (const turn of USER_TURNS) {
    tracer.trace("user", turn);
    for (let hop = 0; hop < 4; hop++) {
      const res = await llm.complete({
        system: AGENTS[active],
        user: `Customer (tier=${state.tier}). History: ${state.summary || "(none)"}\nMessage: ${turn}`,
        json: true,
      });
      calls++;
      const parsed = parseJson(ReplySchema, res.text);
      if (!parsed.ok) throw new Error(`${active}: ${parsed.error}`);
      tracer.trace(`${active} reply`, parsed.value.reply);
      visited.push(active);
      state.summary = `${active} handled a message`; // state travels with the handoff

      if (parsed.value.handoff) {
        // ping-pong guard: refuse a target seen in the last 2 spoken turns
        if (canHandoff(parsed.value.handoff, visited)) {
          tracer.trace("handoff →", { from: active, to: parsed.value.handoff, tier: state.tier });
          successfulHandoffs++;
          active = parsed.value.handoff;
          continue; // the new agent answers the same turn
        }
        tracer.trace("handoff blocked", { attempted: parsed.value.handoff, reason: "ping-pong" });
        blockedHandoffs++;
      }
      handledBy.push(active);
      break;
    }
  }

  return {
    title: "08 · Handoff / Swarm (§3.4.3)",
    summary: `chain ${handledBy.join(" → ")}; ${successfulHandoffs} handoff(s), ${blockedHandoffs} blocked`,
    lines: tracer.lines,
    calls,
    data: { handledBy, successfulHandoffs, blockedHandoffs },
  };
}
