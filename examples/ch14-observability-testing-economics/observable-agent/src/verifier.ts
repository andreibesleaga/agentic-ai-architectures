/**
 * Ch14 §14.6 / §14.9 — Verifier Agent.
 *
 * "Different family on purpose" (§14.6.2 Byzantine consensus) is anchored at
 * two layers: a different SDK (@anthropic-ai/sdk vs. the agent's openai) and
 * a different model family on OpenRouter (a GPT Mini model by default
 * while the primary loop runs a Gemini Flash model).
 *
 * OpenRouter accepts the Anthropic Messages API shape and dispatches to the
 * model named in `model`, including non-Claude models — so we can call
 * a GPT Mini model through the Anthropic SDK against the OpenRouter gateway. If
 * a future OpenRouter change rejects this combination, swap to the OpenAI
 * SDK here (one constructor + one method name).
 */
import Anthropic from "@anthropic-ai/sdk";
import { trace } from "@opentelemetry/api";
import {
  getApiKey,
  OPENROUTER_ANTHROPIC_BASE_URL,
  VERIFIER_MODEL,
} from "./config.ts";

export interface VerifierVerdict {
  pass: boolean;
  reason: string;
}

export type VerifierClient = Pick<Anthropic, "messages">;

export function createVerifierClient(): VerifierClient {
  return new Anthropic({
    apiKey: getApiKey(),
    baseURL: OPENROUTER_ANTHROPIC_BASE_URL,
  });
}

export async function verify(
  goal: string,
  candidate: string,
  client: VerifierClient = createVerifierClient(),
): Promise<VerifierVerdict> {
  const tracer = trace.getTracer("agent");
  return tracer.startActiveSpan("verifier.check", async (span) => {
    span.setAttribute("gen_ai.system", "openrouter");
    span.setAttribute("gen_ai.operation.name", "chat");
    span.setAttribute("gen_ai.request.model", VERIFIER_MODEL);
    try {
      const r = await client.messages.create({
        model: VERIFIER_MODEL,
        max_tokens: 200,
        messages: [
          {
            role: "user",
            content:
              `Goal: ${goal}\n` +
              `Candidate: ${candidate}\n` +
              `Reply ONLY 'PASS' or 'REJECT: <reason>'.`,
          },
        ],
      });
      const block = r.content.find((c) => c.type === "text");
      const text = (block && "text" in block ? block.text : "").trim();
      if (text.startsWith("PASS")) {
        span.setAttribute("verifier.verdict", "pass");
        return { pass: true, reason: "verifier-pass" };
      }
      const reason = text.replace(/^REJECT:\s*/i, "") || "empty";
      span.setAttribute("verifier.verdict", "reject");
      span.setAttribute("verifier.reason", reason);
      return { pass: false, reason };
    } finally {
      span.end();
    }
  });
}
