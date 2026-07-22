/**
 * Ch16 §16.7.4 — typed plan structure the LLM must produce.
 *
 * `StepSchema` and `PlanSchema` are quoted verbatim from the manuscript so
 * the orchestrator's `safeParse` boundary keeps a malformed LLM response from
 * ever touching the sandbox or the MCP server.
 */
import { z } from "zod";

export const StepSchema = z.object({
  kind: z.enum(["tool", "exec"]),
  tool: z.string().optional(),
  args: z.record(z.string(), z.unknown()).optional(),
  command: z.string().optional(),
});

export const PlanSchema = z.object({
  steps: z.array(StepSchema).min(1),
});

export type Step = z.infer<typeof StepSchema>;
export type Plan = z.infer<typeof PlanSchema>;
