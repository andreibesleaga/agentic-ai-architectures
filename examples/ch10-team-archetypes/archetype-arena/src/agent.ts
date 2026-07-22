/**
 * The one agent primitive every archetype is built from (ch10 §10.x runnable).
 *
 * `makeAgent(role, systemPrompt, llm)` returns an agent whose `ask()` does
 * exactly one thing: a single LLM call whose text is parsed as JSON and
 * validated with a zod schema at the boundary. On a validation failure it
 * feeds the *typed* error back to the model and retries once (§3.2.3 "digital
 * common sense"); a second failure throws. `ask()` reports how many underlying
 * calls it made and their summed usage so the caller's `MetricsCollector` can
 * account for the retry.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * ask(user,schema): llm.complete(json) ─text─▶ tryParse (strip ```json fences,
 *   coerce priority/confidence "n"→n) ─▶ safeParse
 *     ok        ─▶ {value, usage, calls:1}
 *     fail once ─▶ retry with the typed error fed back ─▶ tryParse
 *                    ok   ─▶ {value, summed usage, calls:2}
 *                    fail ─▶ throw (unparseable twice)
 */
import type { z } from "zod";
import type { Llm, Usage } from "./llm.ts";

export interface AskResult<T> {
  value: T;
  usage: Usage;
  /** 1 normally, 2 when the first parse failed and the retry succeeded. */
  calls: number;
}

export interface Agent {
  readonly role: string;
  ask<T>(user: string, schema: z.ZodType<T>, model?: string): Promise<AskResult<T>>;
}

function tryParse<T>(
  text: string,
  schema: z.ZodType<T>,
): { ok: true; value: T } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(stripFences(text));
  } catch {
    return { ok: false, error: `Response was not valid JSON. Received: ${text.slice(0, 160)}` };
  }
  // Live models occasionally return numeric fields as strings ("2") — coerce
  // the known numeric fields before validating so the closed schema still holds.
  if (json !== null && typeof json === "object") {
    for (const k of ["priority", "confidence"]) {
      const v = (json as Record<string, unknown>)[k];
      if (typeof v === "string" && /^\d+(\.\d+)?$/.test(v.trim())) {
        (json as Record<string, unknown>)[k] = Number(v.trim());
      }
    }
  }
  const parsed = schema.safeParse(json);
  if (parsed.success) return { ok: true, value: parsed.data };
  const issues = parsed.error.issues
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
  return { ok: false, error: `JSON did not match the required schema: ${issues}` };
}

/** Some models wrap JSON in ```json fences even when asked not to. */
function stripFences(text: string): string {
  const t = text.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(t);
  return fence ? fence[1]!.trim() : t;
}

export function makeAgent(role: string, systemPrompt: string, llm: Llm): Agent {
  return {
    role,
    async ask<T>(user: string, schema: z.ZodType<T>, model?: string): Promise<AskResult<T>> {
      const first = await llm.complete({ system: systemPrompt, user, model, json: true });
      const parsed = tryParse(first.text, schema);
      if (parsed.ok) {
        return { value: parsed.value, usage: first.usage, calls: 1 };
      }

      // Retry once with the typed error fed back to the model.
      const retryUser =
        `${user}\n\nYour previous reply was rejected. ${parsed.error}\n` +
        `Return ONLY a JSON object that satisfies the schema, no prose, no fences.`;
      const second = await llm.complete({ system: systemPrompt, user: retryUser, model, json: true });
      const reparsed = tryParse(second.text, schema);
      const usage: Usage = {
        promptTokens: first.usage.promptTokens + second.usage.promptTokens,
        completionTokens: first.usage.completionTokens + second.usage.completionTokens,
      };
      if (reparsed.ok) {
        return { value: reparsed.value, usage, calls: 2 };
      }
      throw new Error(
        `Agent "${role}" produced unparseable output twice. Last error: ${reparsed.error}`,
      );
    },
  };
}
