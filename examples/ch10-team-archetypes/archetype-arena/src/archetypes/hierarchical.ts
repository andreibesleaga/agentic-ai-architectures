/**
 * Hierarchical / Boss-Worker archetype (§10.1 row 1).
 *
 * A supervisor LLM classifies each ticket and delegates it to the matching
 * specialist worker; the worker drafts the reply; the supervisor does a final
 * QA pass and assembles the batch report. The bottleneck the chapter warns
 * about is visible directly in the metrics: the supervisor participates in
 * *every* ticket (a classify + a QA call each), so coordination calls scale
 * with the workload even though only one worker touches each ticket.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Topology: supervisor ─▶ [account|tech|billing|retention] specialist ─▶
 *           supervisor QA          (serial: one ticket at a time)
 * Per ticket (metrics.record kind):
 *   classify         → "coord"    supervisor is in EVERY ticket
 *   specialist draft → "resolve"
 *   QA verdict       → "coord"    ⇒ 2 coord + 1 resolve per ticket
 * State: resolutions[] · Classification{category,priority 1..3} ·
 *        QaVerdict{approved,notes?}
 * Decisions:
 *   SPECIALIST_ROLE[category] picks the worker
 *   termination: for-loop over tickets (no rounds); QA never blocks assembly
 */
import { z } from "zod";
import type { Llm } from "../llm.ts";
import { makeAgent } from "../agent.ts";
import { CATEGORIES, TicketResolution, type Category, type Ticket } from "../tickets.ts";
import type { MetricsCollector } from "../metrics.ts";
import type { ArchetypeResult, Resolution } from "../archetype.ts";
import { trace } from "../trace.ts";

const Priority = z.union([z.literal(1), z.literal(2), z.literal(3)]);

const Classification = z.object({
  category: z.enum(CATEGORIES),
  priority: Priority,
});

const QaVerdict = z.object({
  approved: z.boolean(),
  notes: z.string().optional(),
});

/** category → the specialist role that owns it. */
const SPECIALIST_ROLE: Record<Category, string> = {
  account: "account-specialist",
  technical: "tech-specialist",
  billing: "billing-specialist",
  retention: "retention-specialist",
};

const SPECIALIST_PROMPT: Record<Category, string> = {
  account:
    "You are the ACCOUNT specialist. Resolve login/password/access tickets. " +
    "Reply with JSON {ticketId, category, priority, draftReply}.",
  technical:
    "You are the TECHNICAL specialist. Diagnose API/500/stack-trace tickets. " +
    "Reply with JSON {ticketId, category, priority, draftReply}.",
  billing:
    "You are the BILLING specialist. Resolve charges/refund tickets. " +
    "Reply with JSON {ticketId, category, priority, draftReply}.",
  retention:
    "You are the RETENTION specialist. Handle churn/cancellation tickets. " +
    "Reply with JSON {ticketId, category, priority, draftReply}.",
};

const SUPERVISOR_PROMPT =
  "You are the SUPERVISOR of a support team. Classify the ticket into one of " +
  "{account, technical, billing, retention} and set priority 1 (highest)..3. " +
  "Reply with JSON {category, priority}.";

const QA_PROMPT =
  "You are the SUPERVISOR doing a QA pass on a drafted reply. " +
  "Reply with JSON {approved: boolean, notes?: string}.";

export async function runHierarchical(
  llm: Llm,
  tickets: Ticket[],
  metrics: MetricsCollector,
): Promise<ArchetypeResult> {
  metrics.start();
  const supervisor = makeAgent("supervisor", SUPERVISOR_PROMPT, llm);
  const qaAgent = makeAgent("supervisor-qa", QA_PROMPT, llm);
  const resolutions: Resolution[] = [];

  // Supervisor is the serial bottleneck: tickets are processed one at a time.
  for (const t of tickets) {
    const cls = await supervisor.ask(`Ticket ${t.id}: ${t.text}`, Classification);
    metrics.record(cls.usage, "coord", cls.calls);
    const category = cls.value.category;
    const role = SPECIALIST_ROLE[category];
    trace("supervisor.classify", { ticket: t.id, category, to: role });

    const specialist = makeAgent(role, SPECIALIST_PROMPT[category], llm);
    const draft = await specialist.ask(
      `Ticket ${t.id}: ${t.text}\nCategory: ${category}, priority: ${cls.value.priority}. ` +
        `Return the full resolution.`,
      TicketResolution,
    );
    metrics.record(draft.usage, "resolve", draft.calls);

    const qa = await qaAgent.ask(
      `Ticket ${t.id} draft: ${draft.value.draftReply}`,
      QaVerdict,
    );
    metrics.record(qa.usage, "coord", qa.calls);
    trace("supervisor.qa", { ticket: t.id, approved: qa.value.approved });

    resolutions.push({ ...draft.value, ticketId: t.id, category, handledBy: role });
    metrics.resolveTicket(t.id);
  }

  metrics.finish();
  return { name: "hierarchical", resolutions, unclaimed: [], metrics: metrics.snapshot() };
}

/** Default offline script: per ticket → classify, specialist draft, QA. */
export function hierarchicalScript(): string[] {
  const plan: Array<{ id: string; category: Category; priority: 1 | 2 | 3; reply: string }> = [
    { id: "T1", category: "account", priority: 2, reply: "Sent you a password-reset link; you'll be back in shortly." },
    { id: "T2", category: "technical", priority: 1, reply: "Reproduced the 500; null-guarding OrderService.summarize, patch shipping today." },
    { id: "T3", category: "billing", priority: 1, reply: "Confirmed the duplicate charge; refund issued, 3-5 business days." },
    { id: "T4", category: "retention", priority: 1, reply: "Escalated the export bug to eng and applied a goodwill credit — let's keep you." },
  ];
  const out: string[] = [];
  for (const p of plan) {
    out.push(JSON.stringify({ category: p.category, priority: p.priority }));
    out.push(JSON.stringify({ ticketId: p.id, category: p.category, priority: p.priority, draftReply: p.reply }));
    out.push(JSON.stringify({ approved: true }));
  }
  return out;
}
