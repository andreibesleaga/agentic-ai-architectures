/**
 * Per-run metrics collector (ch10 §10.5 "metrics to capture per trial").
 *
 * One collector per archetype run. It records wall-clock latency (via an
 * injected `Clock`, never `Date.now`), total LLM calls, prompt/completion
 * tokens from real `usage`, and — the pedagogically important one —
 * *coordination calls*: LLM calls that do not themselves produce a final
 * `draftReply` (classification, bids, votes, QA). The gap between total calls
 * and coordination calls is the "resolution calls" that actually did the work.
 */
import type { Clock } from "./trace.ts";
import type { Usage } from "./llm.ts";

export type CallKind = "coord" | "resolve";

export interface Metrics {
  archetype: string;
  wallMs: number;
  llmCalls: number;
  coordCalls: number;
  /** llmCalls - coordCalls: calls that produced a candidate draftReply. */
  resolveCalls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  ticketsResolved: number;
}

export class MetricsCollector {
  private startedAt = 0;
  private endedAt = 0;
  private llmCalls = 0;
  private coordCalls = 0;
  private promptTokens = 0;
  private completionTokens = 0;
  private readonly resolved = new Set<string>();

  constructor(
    private readonly archetype: string,
    private readonly clock: Clock,
  ) {}

  /** Stamp the run's start. */
  start(): void {
    this.startedAt = this.clock.now();
  }

  /** Stamp the run's end. */
  finish(): void {
    this.endedAt = this.clock.now();
  }

  /**
   * Record `n` underlying LLM calls of one kind, with their summed usage.
   * `agent.ask()` may make two calls (retry-once), so `calls` can be > 1.
   */
  record(usage: Usage, kind: CallKind, calls = 1): void {
    this.llmCalls += calls;
    if (kind === "coord") this.coordCalls += calls;
    this.promptTokens += usage.promptTokens;
    this.completionTokens += usage.completionTokens;
  }

  /** Mark a ticket as having a final resolution. Idempotent per ticket id. */
  resolveTicket(ticketId: string): void {
    this.resolved.add(ticketId);
  }

  ticketsResolved(): number {
    return this.resolved.size;
  }

  snapshot(): Metrics {
    return {
      archetype: this.archetype,
      wallMs: this.endedAt - this.startedAt,
      llmCalls: this.llmCalls,
      coordCalls: this.coordCalls,
      resolveCalls: this.llmCalls - this.coordCalls,
      promptTokens: this.promptTokens,
      completionTokens: this.completionTokens,
      totalTokens: this.promptTokens + this.completionTokens,
      ticketsResolved: this.resolved.size,
    };
  }
}
