/**
 * The shared workload (ch10 §10.4 "no archetype dominates").
 *
 * Four support tickets, each chosen so a different archetype gets to shine:
 * a trivial one (round-robin's throughput), a hard technical one
 * (hierarchical's specialisation), a clear-cut billing one, and a contested
 * retention-vs-bug judgment call (consensus's accuracy under dispute).
 */
import { z } from "zod";

export interface Ticket {
  id: string;
  text: string;
}

/** The four canonical categories a resolution can be filed under. */
export const CATEGORIES = ["account", "technical", "billing", "retention"] as const;
export type Category = (typeof CATEGORIES)[number];

/** The contract every archetype must produce for every ticket it resolves. */
export const TicketResolution = z.object({
  ticketId: z.string(),
  category: z.enum(CATEGORIES),
  priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  draftReply: z.string().min(1),
});
export type TicketResolution = z.infer<typeof TicketResolution>;

export const TICKETS: Ticket[] = [
  {
    id: "T1",
    text: "I forgot my password, can't log in.",
  },
  {
    id: "T2",
    text:
      "GET /v2/orders returns 500 since yesterday's deploy, here's the stack trace: " +
      "TypeError: cannot read 'total' of undefined at OrderService.summarize.",
  },
  {
    id: "T3",
    text: "I was charged twice this month — refund the duplicate.",
  },
  {
    id: "T4",
    text:
      "Your product is terrible; cancelling unless you fix the export bug this week.",
  },
];

/** Expected "ground-truth" category per ticket — used by trace/notes, not asserts. */
export const EXPECTED_CATEGORY: Record<string, Category> = {
  T1: "account",
  T2: "technical",
  T3: "billing",
  T4: "retention",
};
