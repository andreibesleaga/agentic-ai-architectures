/**
 * Consensus / Voting archetype (§10.1 row 2).
 *
 * Three generalist agents independently propose a full `TicketResolution` for
 * each ticket; a majority vote on the *category* decides, and the winning
 * proposer's reply is used. A 3-way split (no majority) is broken by a single
 * moderator call. The chapter's stated weakness — ~3x the token cost — is not
 * asserted in prose here, it simply falls out of the metrics: three resolution
 * calls per ticket instead of one.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Topology: N_VOTERS=3 generalist voters + 1 moderator (tie-break only)
 * Per ticket (metrics.record kind):
 *   each voter proposes → "resolve" ×3      the ~3x resolution cost
 *   tallyVote(categories) → winner
 *   moderator (only on a full split) → "coord"
 * State: proposals[Resolution] · tally{winner|null, counts}
 * Decisions:
 *   tallyVote: strict plurality wins; full 3-way split → winner=null
 *   winner===null → moderator call breaks the tie (coord)
 *   else the winning proposer's draftReply is used
 */
import { z } from "zod";
import type { Llm } from "../llm.ts";
import { makeAgent, type Agent } from "../agent.ts";
import { CATEGORIES, TicketResolution, type Category, type Ticket } from "../tickets.ts";
import type { MetricsCollector } from "../metrics.ts";
import type { ArchetypeResult, Resolution } from "../archetype.ts";
import { trace } from "../trace.ts";

const Moderation = z.object({ category: z.enum(CATEGORIES) });

/** Pure vote tally: a category wins only with a strict plurality; a full split ties. */
export function tallyVote(categories: Category[]): {
  winner: Category | null;
  counts: Record<string, number>;
} {
  const counts: Record<string, number> = {};
  for (const c of categories) counts[c] = (counts[c] ?? 0) + 1;
  let max = 0;
  let leaders: Category[] = [];
  for (const c of categories) {
    const n = counts[c]!;
    if (n > max) {
      max = n;
      leaders = [c];
    } else if (n === max && !leaders.includes(c)) {
      leaders.push(c);
    }
  }
  return { winner: leaders.length === 1 ? leaders[0]! : null, counts };
}

const GENERALIST_PROMPT =
  "You are a generalist support agent. Independently resolve the ticket: pick a " +
  "category from {account, technical, billing, retention}, a priority 1..3, and " +
  "draft a reply. Reply with JSON {ticketId, category, priority, draftReply}.";

const MODERATOR_PROMPT =
  "You are the moderator. The panel split three ways with no majority. Pick the " +
  "single best category from the candidates. Reply with JSON {category}.";

const N_VOTERS = 3;

export async function runConsensus(
  llm: Llm,
  tickets: Ticket[],
  metrics: MetricsCollector,
): Promise<ArchetypeResult> {
  metrics.start();
  const voters: Agent[] = Array.from({ length: N_VOTERS }, (_, i) =>
    makeAgent(`generalist-${i + 1}`, GENERALIST_PROMPT, llm),
  );
  const moderator = makeAgent("moderator", MODERATOR_PROMPT, llm);
  const resolutions: Resolution[] = [];

  for (const t of tickets) {
    const proposals: Resolution[] = [];
    for (const v of voters) {
      const p = await v.ask(`Ticket ${t.id}: ${t.text}`, TicketResolution);
      metrics.record(p.usage, "resolve", p.calls);
      proposals.push({ ...p.value, ticketId: t.id, handledBy: v.role });
    }

    const tally = tallyVote(proposals.map((p) => p.category));
    let winningCategory = tally.winner;

    if (winningCategory === null) {
      const cands = [...new Set(proposals.map((p) => p.category))].join(", ");
      const m = await moderator.ask(`Ticket ${t.id} split between: ${cands}`, Moderation);
      metrics.record(m.usage, "coord", m.calls);
      winningCategory = m.value.category;
      trace("consensus.moderate", { ticket: t.id, pick: winningCategory });
    } else {
      trace("consensus.vote", { ticket: t.id, winner: winningCategory, counts: tally.counts });
    }

    const winner =
      proposals.find((p) => p.category === winningCategory) ?? proposals[0]!;
    resolutions.push({ ...winner, ticketId: t.id, category: winningCategory });
    metrics.resolveTicket(t.id);
  }

  metrics.finish();
  return { name: "consensus", resolutions, unclaimed: [], metrics: metrics.snapshot() };
}

/** Default offline script: three proposals per ticket, clear majorities. */
export function consensusScript(): string[] {
  const proposal = (id: string, category: Category, priority: 1 | 2 | 3, reply: string) =>
    JSON.stringify({ ticketId: id, category, priority, draftReply: reply });

  return [
    // T1 — 3-0 account
    proposal("T1", "account", 2, "Reset link sent; you'll be logged in again shortly."),
    proposal("T1", "account", 2, "Password reset triggered — check your inbox."),
    proposal("T1", "account", 3, "Follow the reset email to regain access."),
    // T2 — 3-0 technical
    proposal("T2", "technical", 1, "The 500 is a null OrderService.summarize; fix in progress."),
    proposal("T2", "technical", 1, "Regression from the deploy; patch shipping today."),
    proposal("T2", "technical", 2, "Confirmed the stack trace; hot-fixing the null path."),
    // T3 — 3-0 billing
    proposal("T3", "billing", 1, "Duplicate charge confirmed; refund issued."),
    proposal("T3", "billing", 1, "Refunding the second charge now, 3-5 days."),
    proposal("T3", "billing", 2, "Second charge reversed; sorry for the trouble."),
    // T4 — 2-1 (retention wins over billing) — the contested ticket
    proposal("T4", "retention", 1, "We hear you — export bug escalated and a credit applied. Stay?"),
    proposal("T4", "retention", 1, "Cancelling this bug to eng now; here's a goodwill credit."),
    proposal("T4", "billing", 2, "I can process the cancellation and prorate the refund."),
  ];
}
