/**
 * Ch14 §14.9 — the simplest observable autonomous agent.
 *
 * ReAct loop + three hard guardrails + circuit breaker at 75 % budget +
 * Verifier Agent gate. OTel spans on every level. FINAL: stop condition.
 */
import OpenAI from "openai";
import { trace, SpanStatusCode, type Span } from "@opentelemetry/api";
import {
  DEGRADE_AT,
  MAX_ITERATIONS,
  MAX_TOKENS,
  MAX_WALL_CLOCK_MS,
  OPENROUTER_BASE_URL,
  PRIMARY_MODEL,
  SMALL_MODEL,
  getApiKey,
} from "./config.ts";
import { verify, type VerifierClient } from "./verifier.ts";
import type { Result } from "./result.ts";

type ChatMessage = { role: "user" | "assistant" | "system"; content: string };

/**
 * Minimal slice of the OpenAI client we use. Keeping this interface narrow
 * means tests can inject a fake without depending on the full openai types.
 */
export interface AgentClient {
  chat: {
    completions: {
      create: (params: {
        model: string;
        max_tokens: number;
        messages: ChatMessage[];
      }) => Promise<{
        choices: { message: { role: "assistant"; content: string | null } }[];
        usage?: { prompt_tokens: number; completion_tokens: number };
      }>;
    };
  };
}

export function createAgentClient(): AgentClient {
  return new OpenAI({
    apiKey: getApiKey(),
    baseURL: OPENROUTER_BASE_URL,
  }) as unknown as AgentClient;
}

export interface RunAgentOptions {
  client?: AgentClient;
  verifierClient?: VerifierClient;
  /** Source of "now" for the wall-clock guard — swappable in tests. */
  now?: () => number;
}

export async function runAgent(
  goal: string,
  opts: RunAgentOptions = {},
): Promise<Result> {
  const client = opts.client ?? createAgentClient();
  const now = opts.now ?? Date.now;
  const tracer = trace.getTracer("agent");

  return tracer.startActiveSpan("agent.execute", async (root) => {
    root.setAttribute("agent.goal_length", goal.length);
    const started = now();
    let totalTokens = 0;
    let model = PRIMARY_MODEL;
    const messages: ChatMessage[] = [{ role: "user", content: goal }];

    for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
      // Hard guards — deterministic, non-overridable per §14.9.1 acceptance (b).
      if (totalTokens >= MAX_TOKENS) {
        return terminate(root, iter, totalTokens, "budget-exhausted");
      }
      if (now() - started > MAX_WALL_CLOCK_MS) {
        return terminate(root, iter, totalTokens, "wall-clock-exceeded");
      }

      // Circuit breaker: degrade to small model at 75 % of budget per §14.9.1 (c).
      if (totalTokens / MAX_TOKENS >= DEGRADE_AT && model === PRIMARY_MODEL) {
        model = SMALL_MODEL;
        root.addEvent("circuit-breaker.degrade", {
          from: PRIMARY_MODEL,
          to: SMALL_MODEL,
          totalTokens,
        });
      }

      const text = await tracer.startActiveSpan(
        "agent.plan",
        async (planSpan) => {
          planSpan.setAttribute("agent.iteration", iter);
          planSpan.setAttribute("gen_ai.system", "openrouter");
          planSpan.setAttribute("gen_ai.operation.name", "chat");
          planSpan.setAttribute("gen_ai.request.model", model);
          try {
            const r = await client.chat.completions.create({
              model,
              max_tokens: 1024,
              messages,
            });
            const usage = r.usage;
            if (usage) {
              planSpan.setAttribute(
                "gen_ai.usage.input_tokens",
                usage.prompt_tokens,
              );
              planSpan.setAttribute(
                "gen_ai.usage.output_tokens",
                usage.completion_tokens,
              );
              totalTokens += usage.prompt_tokens + usage.completion_tokens;
            }
            return r.choices[0]?.message?.content ?? "";
          } finally {
            planSpan.end();
          }
        },
      );

      messages.push({ role: "assistant", content: text });

      if (text.includes("FINAL:")) {
        const candidate = text.split("FINAL:")[1]?.trim() ?? "";
        const verdict = await verify(goal, candidate, opts.verifierClient);
        root.setAttribute("agent.decision", "final_answer");
        if (!verdict.pass) {
          root.setStatus({
            code: SpanStatusCode.ERROR,
            message: "verifier-rejected",
          });
          root.end();
          return {
            ok: false,
            reason: `verifier-rejected: ${verdict.reason}`,
            iterations: iter + 1,
            totalTokens,
          };
        }
        root.setStatus({ code: SpanStatusCode.OK });
        root.end();
        return {
          ok: true,
          output: candidate,
          iterations: iter + 1,
          totalTokens,
        };
      }

      // No FINAL yet → loop. A real implementation would dispatch tools here.
      messages.push({
        role: "user",
        content: "Continue. End with FINAL: <answer>.",
      });
    }
    return terminate(root, MAX_ITERATIONS, totalTokens, "iteration-cap");
  });
}

function terminate(
  span: Span,
  iter: number,
  tokens: number,
  reason: string,
): Result {
  span.setStatus({ code: SpanStatusCode.ERROR, message: reason });
  span.end();
  return { ok: false, reason, iterations: iter, totalTokens: tokens };
}
