/**
 * Ch16 §16.7.4 — the hybrid orchestrator loop.
 *
 * Verbatim shape from the manuscript skeleton, with one addition: the §16.7.1
 * acceptance criterion (d) "On exhaustion, write a reflection to the §6.4
 * Experience Buffer" is realised by calling `writeReflection()` before
 * returning the exhaustion result.
 */
import { PlanSchema } from "./schemas.ts";
import type { AgentSandbox, SandboxExecResult } from "./sandbox.ts";
import type { IMcpClient } from "./mcp-client.ts";
import type { LlmClient } from "./llm.ts";
import { writeReflection } from "./reflection.ts";
import { MAX_ITER, REFLECTIONS_PATH, TOKEN_BUDGET } from "./config.ts";

export interface HybridResultOk {
  ok: true;
  trace: unknown[];
  iterations: number;
  totalTokens: number;
}

export interface HybridResultErr {
  ok: false;
  reason: "budget-exhausted" | "iteration-cap";
  trace: unknown[];
  iterations: number;
  totalTokens: number;
}

export type HybridResult = HybridResultOk | HybridResultErr;

export interface HybridContext {
  llm: LlmClient;
  sandbox: AgentSandbox;
  mcp: IMcpClient;
  budgetTokens?: number;
  maxIter?: number;
  reflectionsPath?: string;
}

export async function runHybridAgent(
  goal: string,
  ctx: HybridContext,
): Promise<HybridResult> {
  const trace: unknown[] = [];
  const budget = ctx.budgetTokens ?? TOKEN_BUDGET;
  const maxIter = ctx.maxIter ?? MAX_ITER;
  const reflectionsPath = ctx.reflectionsPath ?? REFLECTIONS_PATH;
  let spent = 0;
  let iterations = 0;

  for (let i = 0; i < maxIter; i++) {
    iterations = i + 1;
    if (spent >= budget) {
      const reason = "budget-exhausted" as const;
      await writeReflection(reflectionsPath, {
        goal,
        reason,
        iterations,
        trace,
      });
      return { ok: false, reason, trace, iterations, totalTokens: spent };
    }

    const proposal = await ctx.llm.propose(goal, trace);
    spent += proposal.tokensUsed;
    const parsed = PlanSchema.safeParse(proposal.candidate);
    if (!parsed.success) {
      trace.push({ rejected: "schema" });
      continue;
    }

    let stepsExecuted = 0;
    for (const step of parsed.data.steps) {
      if (step.kind === "exec" && step.command) {
        const r: SandboxExecResult = await ctx.sandbox.shell.exec({
          command: step.command,
        });
        spent += r.tokensUsed ?? 0;
        trace.push({ exec: step.command, result: r });
        stepsExecuted++;
      } else if (step.kind === "tool" && step.tool) {
        const r = await ctx.mcp.callTool(step.tool, step.args ?? {});
        trace.push({ tool: step.tool, args: step.args ?? {}, result: r });
        stepsExecuted++;
      } else {
        trace.push({ rejected: "step-shape", step });
      }
    }

    if (stepsExecuted > 0) {
      return { ok: true, trace, iterations, totalTokens: spent };
    }
  }

  const reason = "iteration-cap" as const;
  await writeReflection(reflectionsPath, {
    goal,
    reason,
    iterations,
    trace,
  });
  return { ok: false, reason, trace, iterations, totalTokens: spent };
}
