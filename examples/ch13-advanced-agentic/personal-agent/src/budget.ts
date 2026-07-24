// Per-run budget enforcement. Implements the manuscript §13.10.5 `runConfig`
// fields (maxTokens / maxIterations / maxWallClockMs) as a single small class
// so the orchestrator can ask one question — `b.exceeded()` — after every step.

export type BudgetReason = "tokens" | "iterations" | "wallclock";

export interface BudgetOptions {
  maxTokens?: number;
  maxIterations?: number;
  maxWallClockMs?: number;
}

export class Budget {
  readonly maxTokens: number;
  readonly maxIterations: number;
  readonly deadline: number;

  private tokensUsed = 0;
  private iterationsUsed = 0;

  constructor(opts: BudgetOptions = {}) {
    this.maxTokens = opts.maxTokens ?? 50_000;
    this.maxIterations = opts.maxIterations ?? 6;
    this.deadline = Date.now() + (opts.maxWallClockMs ?? 30_000);
  }

  charge(usage: { input_tokens?: number; output_tokens?: number }): void {
    this.tokensUsed += (usage.input_tokens ?? 0) + (usage.output_tokens ?? 0);
  }

  tick(): void {
    this.iterationsUsed += 1;
  }

  exceeded(): BudgetReason | null {
    if (this.tokensUsed > this.maxTokens) return "tokens";
    if (this.iterationsUsed > this.maxIterations) return "iterations";
    if (Date.now() > this.deadline) return "wallclock";
    return null;
  }

  snapshot(): { tokensUsed: number; iterationsUsed: number; msRemaining: number } {
    return {
      tokensUsed: this.tokensUsed,
      iterationsUsed: this.iterationsUsed,
      msRemaining: Math.max(0, this.deadline - Date.now()),
    };
  }
}

export function budgetFromEnv(): BudgetOptions {
  const num = (k: string): number | undefined => {
    const v = process.env[k];
    if (!v) return undefined;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  return {
    maxTokens: num("BUDGET_MAX_TOKENS"),
    maxIterations: num("BUDGET_MAX_ITERATIONS"),
    maxWallClockMs: num("BUDGET_MAX_WALLCLOCK_MS"),
  };
}
