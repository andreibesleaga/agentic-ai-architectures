/**
 * Shared shape every archetype run returns (ch10 §10.x runnable).
 */
import type { z } from "zod";
import type { TicketResolution } from "./tickets.ts";
import type { Metrics } from "./metrics.ts";

/** A resolved ticket plus which worker/role produced it (for the trace/asserts). */
export interface Resolution extends TicketResolution {
  handledBy: string;
}

export interface ArchetypeResult {
  name: string;
  resolutions: Resolution[];
  /** Ticket ids left unresolved (only the blackboard hard-stop produces these). */
  unclaimed: string[];
  metrics: Metrics;
}

/** Small helper so schema literals read cleanly in the archetype files. */
export type Schema<T> = z.ZodType<T>;
