// The plan proposer. When OPENROUTER_API_KEY is set, a real LLM proposes plans;
// otherwise a deterministic scripted proposer cycles through three plans:
//   1. invalid (one step cites no evidence -> rejected as `schema-invalid`)
//   2. low-score (missing the required "validate-evidence" tool)
//   3. valid (satisfies all gates)
// This keeps tests deterministic offline while still demonstrating the loop's
// re-proposal behaviour on rejection.

import type { Plan, Rejection } from "./loop.ts";

const SCRIPTED_PLANS: Plan[] = [
  // 1. Invalid — one step has no evidence. `StepSchema.evidence` is `.min(1)`, so this plan is
  // rejected by `PlanSchema.safeParse` as `schema-invalid` before `validate()` ever runs. (The
  // validator's own `missing-evidence` branch is reached only by a hand-built plan — see
  // loop.test.ts — because a schema-valid plan can never have an empty evidence array.)
  {
    steps: [
      { id: "s1", tool: "search", args: { query: "topic" }, evidence: ["seed-source"] },
      { id: "s2", tool: "draft", args: { topic: "topic" }, evidence: [] as string[] },
    ],
  },
  // 2. Low-score — skips the required `validate-evidence` tool; scorer rejects.
  {
    steps: [
      { id: "s1", tool: "search", args: { query: "topic" }, evidence: ["seed-source"] },
      { id: "s2", tool: "draft", args: { topic: "topic" }, evidence: ["doc-A"] },
    ],
  },
  // 3. Valid — covers required tools, distinct calls, all evidence cited.
  {
    steps: [
      { id: "s1", tool: "search", args: { query: "topic" }, evidence: ["seed-source"] },
      { id: "s2", tool: "validate-evidence", args: { ids: ["doc-A"] }, evidence: ["doc-A"] },
      { id: "s3", tool: "draft", args: { topic: "topic" }, evidence: ["doc-A"] },
    ],
  },
];

export function makeScriptedProposer(): (goal: string, prior?: Rejection) => Promise<unknown> {
  let i = 0;
  return async () => SCRIPTED_PLANS[i++ % SCRIPTED_PLANS.length]!;
}

// The LLM-backed proposer. It holds ONE scripted fallback for its whole lifetime, so every
// fallback (no key, provider 4xx such as a retired model ID, unparseable reply, network error)
// advances the same invalid -> low-score -> valid sequence and the loop still converges.
// Create one proposer per loop run.
export function makeLlmProposer(
  apiKey = process.env.OPENROUTER_API_KEY,
  model = process.env.OPENROUTER_MODEL ?? "~anthropic/claude-haiku-latest",
): (goal: string, prior?: Rejection) => Promise<unknown> {
  const scripted = makeScriptedProposer();
  return (goal, prior) => llmPropose(goal, prior, apiKey, model, scripted);
}

async function llmPropose(
  goal: string,
  prior: Rejection | undefined,
  apiKey: string | undefined,
  model: string,
  scripted: (goal: string, prior?: Rejection) => Promise<unknown>,
): Promise<unknown> {
  if (!apiKey) {
    // Fall back to the run's scripted proposer if no key.
    return scripted(goal, prior);
  }

  const priorNote = prior
    ? `Your previous plan was rejected: ${prior.reason}${prior.offendingStepId ? ` (step ${prior.offendingStepId})` : ""}. Fix it.`
    : "This is your first attempt.";

  const system = `You are a plan proposer. Output a JSON object matching:
{ "steps": [ { "id": string, "tool": string, "args": object, "evidence": string[] (>=1) } ] }
Available tools: search, validate-evidence, draft, execute.
Required tools (must appear): search, validate-evidence.
Every step needs at least one evidence citation. Avoid duplicate tool calls. At most one "execute" step.`;
  const user = `Goal: ${goal}\n${priorNote}\nReturn ONLY the JSON, no prose.`;

  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: { type: "json_object" },
        max_tokens: 600,
      }),
    });
    if (!res.ok) return scripted(goal, prior);
    const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = body.choices?.[0]?.message?.content?.trim() ?? "";
    try {
      return JSON.parse(text);
    } catch {
      return scripted(goal, prior);
    }
  } catch {
    return scripted(goal, prior);
  }
}
