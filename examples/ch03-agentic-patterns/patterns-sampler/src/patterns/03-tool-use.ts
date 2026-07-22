/**
 * 03 · Tool Use & ACI (§3.3.2)
 *
 * Scenario: "How many seconds are in 3.5 weeks?" Two tools live in a registry,
 * each with its own zod schema: `convert_units` and `calculator`. The model
 * emits {kind:"tool", tool, args} JSON; the Agent-Computer Interface boundary
 * `safeParse`s the args against the tool's schema. The mock's FIRST call is
 * deliberately invalid (`weeks` passed as the string "3.5") — the typed error is
 * fed back (digital common sense), the retry is valid, and the final answer is
 * returned. This boundary is exactly what MCP standardises in Ch 12.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Flow:  question ─▶ llm.complete ─JSON step─▶
 *          kind==="tool"  ─▶ callTool() ─ACI safeParse─▶ obs (ok | typed error)
 *          kind==="final" ─▶ return answer
 *        loop for step in 0..maxSteps(=6); errors feed back as observations
 * State: observations[string]  ·  sawError  ·  toolCalls
 * Decisions:
 *   parseJson fail   → push "error:…" observation, continue
 *   tool schema fail → ToolResult{isError} fed back (digital common sense)
 *   kind==="final"   → return; step budget exhausted → empty answer
 */
import { type Llm, parseJson } from "../llm.ts";
import { z, type ZodType } from "zod";
import { type PatternResult, type RunOpts, runtime } from "./common.ts";

export interface Tool {
  name: string;
  schema: ZodType;
  run(args: unknown): string;
}

export type ToolResult =
  | { isError: false; value: string }
  | { isError: true; message: string };

const ConvertArgs = z.object({ weeks: z.number() });
const CalcArgs = z.object({
  a: z.number(),
  b: z.number(),
  op: z.enum(["+", "-", "*", "/"]),
});

export const registry: Record<string, Tool> = {
  convert_units: {
    name: "convert_units",
    schema: ConvertArgs,
    run: (args) => {
      const { weeks } = args as z.infer<typeof ConvertArgs>;
      return String(weeks * 7 * 24 * 60 * 60); // weeks → seconds
    },
  },
  calculator: {
    name: "calculator",
    schema: CalcArgs,
    run: (args) => {
      const { a, b, op } = args as z.infer<typeof CalcArgs>;
      const v = op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : a / b;
      return String(v);
    },
  },
};

/** The ACI boundary: validate args, run safely, return typed errors. Pure. */
export function callTool(name: string, args: unknown): ToolResult {
  const tool = registry[name];
  if (!tool) return { isError: true, message: `unknown tool: ${name}` };
  const parsed = tool.schema.safeParse(args);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    return { isError: true, message: `invalid args for ${name}: ${msg}` };
  }
  try {
    return { isError: false, value: tool.run(parsed.data) };
  } catch (e) {
    return { isError: true, message: (e as Error).message };
  }
}

const StepSchema = z.union([
  z.object({ kind: z.literal("tool"), tool: z.string(), args: z.unknown() }),
  z.object({ kind: z.literal("final"), answer: z.string() }),
]);

export const script: string[] = [
  // first call — invalid: weeks is a string
  '{"kind":"tool","tool":"convert_units","args":{"weeks":"3.5"}}',
  // retry — valid
  '{"kind":"tool","tool":"convert_units","args":{"weeks":3.5}}',
  // final answer, grounded in the tool result
  '{"kind":"final","answer":"3.5 weeks is 2116800 seconds."}',
];

const SYSTEM =
  "Answer the question using tools. Tools: " +
  "convert_units({weeks:number})→seconds, calculator({a:number,b:number,op:'+|-|*|/'}). " +
  'Reply ONLY JSON: {"kind":"tool","tool":name,"args":{...}} or {"kind":"final","answer":string}. ' +
  "If a tool returns an error, correct the args and try again.";

export async function run(
  llm: Llm,
  opts?: RunOpts,
): Promise<PatternResult<{ answer: string; sawError: boolean; toolCalls: number }>> {
  const { tracer } = runtime(opts);
  const question = "How many seconds are in 3.5 weeks?";
  const observations: string[] = [];
  const maxSteps = 6;
  let sawError = false;
  let toolCalls = 0;

  for (let step = 0; step < maxSteps; step++) {
    const user =
      `Question: ${question}\n` +
      `Observations: ${observations.length ? observations.join(" | ") : "(none)"}`;
    const res = await llm.complete({ system: SYSTEM, user, json: true });
    const parsed = parseJson(StepSchema, res.text);
    if (!parsed.ok) {
      tracer.trace("parse.error", parsed.error);
      observations.push(`error: ${parsed.error}`);
      continue;
    }
    if (parsed.value.kind === "final") {
      tracer.trace("final", parsed.value.answer);
      return {
        title: "03 · Tool Use & ACI (§3.3.2)",
        summary: parsed.value.answer,
        lines: tracer.lines,
        calls: step + 1,
        data: { answer: parsed.value.answer, sawError, toolCalls },
      };
    }
    toolCalls++;
    tracer.trace("tool.call", { tool: parsed.value.tool, args: parsed.value.args });
    const result = callTool(parsed.value.tool, parsed.value.args);
    if (result.isError) {
      sawError = true;
      tracer.trace("tool.error", result.message); // fed back to the model
      observations.push(`${parsed.value.tool} error: ${result.message}`);
    } else {
      tracer.trace("tool.ok", result.value);
      observations.push(`${parsed.value.tool} → ${result.value}`);
    }
  }

  return {
    title: "03 · Tool Use & ACI (§3.3.2)",
    summary: "no final answer within step budget",
    lines: tracer.lines,
    calls: maxSteps,
    data: { answer: "", sawError, toolCalls },
  };
}
