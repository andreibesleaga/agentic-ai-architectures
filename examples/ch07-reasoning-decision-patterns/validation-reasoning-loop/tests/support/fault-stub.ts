// Fault-injection stub for the model call of the plan proposer.
//
// The proposer reaches the provider through `fetch` (OpenRouter chat completions), so that is the
// seam: `faultyFetch(schedule)` returns a function to put in `globalThis.fetch`. It follows a
// schedule, one entry per call: "ok" or a fault name. When the schedule is used up, every further
// call is "ok". No clock, no network, no API key; the only randomness is the seeded generator
// below, which is the same in all three companion repositories.

export const FAULTS = [
  "call_error",
  "timeout",
  "rate_limit",
  "truncated",
  "invalid_json",
  "wrong_shape",
  "empty",
  "noisy",
] as const;

export type Fault = (typeof FAULTS)[number];
export type Entry = "ok" | Fault;

// A plan that passes every gate of the loop.
const VALID_PLAN = {
  steps: [
    { id: "s1", tool: "search", args: { query: "topic" }, evidence: ["seed-source"] },
    { id: "s2", tool: "validate-evidence", args: { ids: ["doc-A"] }, evidence: ["doc-A"] },
    { id: "s3", tool: "draft", args: { topic: "topic" }, evidence: ["doc-A"] },
  ],
};
export const VALID_PLAN_TEXT = JSON.stringify(VALID_PLAN);

function completion(content: string, finishReason = "stop"): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: finishReason }] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function respond(entry: Entry): Response {
  switch (entry) {
    case "ok":
      return completion(VALID_PLAN_TEXT);
    case "call_error":
      throw new Error("injected: provider error");
    case "timeout": {
      const err = new Error("injected: timed out");
      err.name = "TimeoutError";
      throw err;
    }
    case "rate_limit":
      return new Response(JSON.stringify({ error: { message: "injected: rate limited" } }), {
        status: 429,
        headers: { "content-type": "application/json", "retry-after": "1" },
      });
    case "truncated":
      return completion(VALID_PLAN_TEXT.slice(0, Math.floor(VALID_PLAN_TEXT.length / 2)), "length");
    case "invalid_json":
      return completion("{not json");
    case "wrong_shape":
      // Valid JSON, but a step has only an id.
      return completion(JSON.stringify({ steps: [{ id: "s1" }] }));
    case "empty":
      return completion("");
    case "noisy":
      return completion(`Here is the plan:\n\`\`\`json\n${VALID_PLAN_TEXT}\n\`\`\`\nLet me know if you need changes.`);
  }
}

export type FaultyFetch = typeof fetch & { served: Entry[] };

export function faultyFetch(schedule: readonly Entry[]): FaultyFetch {
  const served: Entry[] = [];
  const fn = (async () => {
    const entry = schedule[served.length] ?? "ok";
    served.push(entry);
    return respond(entry);
  }) as unknown as FaultyFetch;
  fn.served = served;
  return fn;
}

// Seeded schedule, identical in every language:
// state = seed; each step state = (1103515245 * state + 12345) mod 2^31;
// u = state / 2^31; entry = "ok" if u >= rate, else faults[state mod faults.length].
export function seededSchedule(
  seed: number,
  length: number,
  rate: number,
  faults: readonly Fault[] = FAULTS,
): Entry[] {
  const M = 2n ** 31n;
  let state = BigInt(seed);
  const out: Entry[] = [];
  for (let i = 0; i < length; i++) {
    state = (1103515245n * state + 12345n) % M;
    const u = Number(state) / 2 ** 31;
    out.push(u >= rate ? "ok" : faults[Number(state % BigInt(faults.length))]!);
  }
  return out;
}
