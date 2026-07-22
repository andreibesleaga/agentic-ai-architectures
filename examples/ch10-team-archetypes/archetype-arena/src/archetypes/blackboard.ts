/**
 * Peer-to-Peer / Swarm (Blackboard) archetype (§10.1 row 4).
 *
 * All tickets are posted to a shared board. Each round every specialist bids
 * `{ticketId, confidence}` (one LLM call each — these are pure coordination);
 * the speaker-selection rule hands the ticket to the highest-confidence bidder,
 * who then resolves it. The chapter's "hard to terminate" weakness is made
 * explicit in code: there is a `maxRounds` hard stop, and if a round produces
 * no confident bid nothing gets claimed — so a pathological board can burn all
 * six rounds and still report unclaimed tickets.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Topology: shared board + 4 specialist bidders/resolvers, no boss
 * Per round (while board.size>0 && round<MAX_ROUNDS=6), metrics.record kind:
 *   every specialist bids {ticketId,confidence} → "coord"
 *   speaker-selection: highest confidence claims → resolve → "resolve"
 *                      board.delete(id)
 * State: board Map<id,Ticket> · bids[{cat,ticketId,confidence}] · round
 * Decisions:
 *   best===null || confidence<=0 → continue (no claim; "hard to terminate")
 *   round>=MAX_ROUNDS (6)        → stop, remaining ids reported unclaimed
 */
import { z } from "zod";
import type { Llm } from "../llm.ts";
import { makeAgent, type Agent } from "../agent.ts";
import {
  CATEGORIES,
  TicketResolution,
  type Category,
  type Ticket,
} from "../tickets.ts";
import type { MetricsCollector } from "../metrics.ts";
import type { ArchetypeResult, Resolution } from "../archetype.ts";
import { trace } from "../trace.ts";

export const MAX_ROUNDS = 6;

const Bid = z.object({
  ticketId: z.string(),
  confidence: z.number(),
});

const SPECIALISTS: Category[] = [...CATEGORIES];

const BID_PROMPT = (cat: Category) =>
  `You are the ${cat.toUpperCase()} specialist on a shared board. Look at the ` +
  `open tickets and bid on the ONE you are most confident you should own. ` +
  `Reply with JSON {ticketId, confidence} where confidence is 0..1 (0 = not mine).`;

const RESOLVE_PROMPT = (cat: Category) =>
  `You are the ${cat.toUpperCase()} specialist. You have claimed a ticket — ` +
  `resolve it. Reply with JSON {ticketId, category, priority, draftReply} — ` +
  `category one of account|technical|billing|retention, priority a JSON number 1, 2 or 3.`;

export async function runBlackboard(
  llm: Llm,
  tickets: Ticket[],
  metrics: MetricsCollector,
): Promise<ArchetypeResult> {
  metrics.start();
  const bidders: Array<{ cat: Category; agent: Agent }> = SPECIALISTS.map((cat) => ({
    cat,
    agent: makeAgent(`${cat}-specialist`, BID_PROMPT(cat), llm),
  }));
  const resolverFor = new Map<Category, Agent>(
    SPECIALISTS.map((cat) => [cat, makeAgent(`${cat}-resolver`, RESOLVE_PROMPT(cat), llm)]),
  );

  const board = new Map(tickets.map((t) => [t.id, t]));
  const resolutions: Resolution[] = [];
  let round = 0;

  while (board.size > 0 && round < MAX_ROUNDS) {
    round += 1;
    const open = [...board.values()].map((t) => `${t.id}: ${t.text}`).join(" | ");

    // Every specialist bids (pure coordination).
    const bids: Array<{ cat: Category; ticketId: string; confidence: number }> = [];
    for (const { cat, agent } of bidders) {
      const b = await agent.ask(`Open tickets: ${open}`, Bid);
      metrics.record(b.usage, "coord", b.calls);
      if (board.has(b.value.ticketId)) {
        bids.push({ cat, ticketId: b.value.ticketId, confidence: b.value.confidence });
      }
    }

    // Speaker-selection rule: highest confidence claims — but only if confident.
    const best = bids.reduce<(typeof bids)[number] | null>(
      (top, b) => (top === null || b.confidence > top.confidence ? b : top),
      null,
    );

    if (!best || best.confidence <= 0) {
      trace("blackboard.round", { round, claimed: null, board: board.size });
      continue; // no progress this round — the "hard to terminate" failure mode
    }

    const ticket = board.get(best.ticketId)!;
    const resolver = resolverFor.get(best.cat)!;
    const r = await resolver.ask(
      `Ticket ${ticket.id}: ${ticket.text}`,
      TicketResolution,
    );
    metrics.record(r.usage, "resolve", r.calls);
    board.delete(ticket.id);
    resolutions.push({ ...r.value, ticketId: ticket.id, handledBy: resolver.role });
    metrics.resolveTicket(ticket.id);
    trace("blackboard.round", {
      round,
      claimedBy: best.cat,
      ticket: ticket.id,
      confidence: best.confidence,
    });
  }

  metrics.finish();
  return {
    name: "blackboard",
    resolutions,
    unclaimed: [...board.keys()],
    metrics: metrics.snapshot(),
  };
}

/** Default offline script: four rounds, each claiming one ticket, board empties. */
export function blackboardScript(): string[] {
  const bid = (id: string, c: number) => JSON.stringify({ ticketId: id, confidence: c });
  const res = (id: string, cat: Category, p: 1 | 2 | 3, reply: string) =>
    JSON.stringify({ ticketId: id, category: cat, priority: p, draftReply: reply });
  return [
    // Round 1 — account/T1 wins (0.9)
    bid("T1", 0.9), bid("T2", 0.8), bid("T3", 0.7), bid("T4", 0.6),
    res("T1", "account", 2, "Reset link sent — you'll be back in within minutes."),
    // Round 2 — tech/T2 wins (0.85)
    bid("T2", 0.1), bid("T2", 0.85), bid("T3", 0.7), bid("T4", 0.6),
    res("T2", "technical", 1, "Null in OrderService.summarize after the deploy; patch out today."),
    // Round 3 — billing/T3 wins (0.75)
    bid("T3", 0.1), bid("T3", 0.2), bid("T3", 0.75), bid("T4", 0.6),
    res("T3", "billing", 1, "Duplicate charge confirmed and refunded."),
    // Round 4 — retention/T4 wins (0.7)
    bid("T4", 0.1), bid("T4", 0.1), bid("T4", 0.1), bid("T4", 0.7),
    res("T4", "retention", 1, "Export bug escalated and a goodwill credit applied — let's fix this together."),
  ];
}

/**
 * Pathological offline script: every specialist bids confidence 0 every round,
 * so nothing is ever claimed. The run burns all `MAX_ROUNDS` and reports every
 * ticket as unclaimed — the "hard to terminate" weakness, made testable.
 */
export function blackboardTimeoutScript(ticketIds: string[]): string[] {
  const bid = (id: string) => JSON.stringify({ ticketId: id, confidence: 0 });
  const out: string[] = [];
  for (let r = 0; r < MAX_ROUNDS; r++) {
    for (const cat of SPECIALISTS) {
      // Each specialist bids 0 on some open ticket (ticket id kept on-board).
      out.push(bid(ticketIds[SPECIALISTS.indexOf(cat) % ticketIds.length]!));
    }
  }
  return out;
}
