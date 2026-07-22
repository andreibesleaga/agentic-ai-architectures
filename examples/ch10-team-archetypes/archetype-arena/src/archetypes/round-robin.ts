/**
 * Round-Robin / Dispatcher archetype (§10.1 row 3).
 *
 * A deterministic rotation deals the tickets across a flat pool of identical
 * generalist workers — and crucially there is *no LLM in the dispatch step*:
 * that cheapness is the whole point. Workers run in parallel and share no
 * state, so coordination cost is zero. The trade-off the chapter names shows
 * up on T4: a generalist with no retention specialisation writes the weaker
 * answer.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Topology: flat pool of N_WORKERS=3 generalists, run in parallel, share nothing
 * Dispatch: ticket i → worker (i mod N_WORKERS)   NO LLM (zero coordination)
 * Per ticket (metrics.record kind):
 *   worker resolves once → "resolve"   no "coord" calls anywhere
 * State: assignments[{ticket,worker}] · settled[] · resolutions[]
 * Decisions:
 *   dispatch is pure arithmetic (i % workerCount)
 *   termination: single Promise.all pass — no rounds, no votes
 */
import type { Llm } from "../llm.ts";
import { makeAgent, type Agent } from "../agent.ts";
import { TicketResolution, type Ticket } from "../tickets.ts";
import type { MetricsCollector } from "../metrics.ts";
import type { ArchetypeResult, Resolution } from "../archetype.ts";
import { trace } from "../trace.ts";

const WORKER_PROMPT =
  "You are a generalist support worker in a flat pool. Resolve whatever ticket " +
  "you are handed. Reply with JSON {ticketId, category, priority, draftReply} — " +
  "category one of account|technical|billing|retention, priority a JSON number 1, 2 or 3.";

const N_WORKERS = 3;

/** Pure, LLM-free dispatch: ticket i → worker (i mod workerCount), 0-based. */
export function dispatch(
  tickets: Ticket[],
  workerCount = N_WORKERS,
): Array<{ ticket: Ticket; worker: number }> {
  return tickets.map((t, i) => ({ ticket: t, worker: i % workerCount }));
}

export async function runRoundRobin(
  llm: Llm,
  tickets: Ticket[],
  metrics: MetricsCollector,
): Promise<ArchetypeResult> {
  metrics.start();
  const workers: Agent[] = Array.from({ length: N_WORKERS }, (_, i) =>
    makeAgent(`worker-${i + 1}`, WORKER_PROMPT, llm),
  );
  const assignments = dispatch(tickets, N_WORKERS);

  // Workers run in parallel and share no state.
  const settled = await Promise.all(
    assignments.map(async ({ ticket, worker }) => {
      const agent = workers[worker]!;
      trace("dispatch", { ticket: ticket.id, to: agent.role });
      const r = await agent.ask(`Ticket ${ticket.id}: ${ticket.text}`, TicketResolution);
      return { r, ticket, role: agent.role };
    }),
  );

  const resolutions: Resolution[] = [];
  for (const { r, ticket, role } of settled) {
    metrics.record(r.usage, "resolve", r.calls);
    resolutions.push({ ...r.value, ticketId: ticket.id, handledBy: role });
    metrics.resolveTicket(ticket.id);
  }

  metrics.finish();
  return { name: "round-robin", resolutions, unclaimed: [], metrics: metrics.snapshot() };
}

/** Default offline script: one resolution per ticket, in dispatch order. */
export function roundRobinScript(): string[] {
  const r = (id: string, category: string, priority: number, reply: string) =>
    JSON.stringify({ ticketId: id, category, priority, draftReply: reply });
  return [
    r("T1", "account", 2, "Here's your password reset link — you're all set."),
    r("T2", "technical", 1, "Looks like a 500 on /v2/orders; forwarding to engineering."),
    r("T3", "billing", 1, "I see the duplicate charge; a refund is on its way."),
    // W1 again, generalist — weaker retention answer (no specialisation): the teachable artifact.
    r("T4", "billing", 2, "I can cancel your account and refund this period if you'd like."),
  ];
}
