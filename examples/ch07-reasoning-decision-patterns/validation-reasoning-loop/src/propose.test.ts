// The LLM-backed proposer's offline fallback must be stateful for the whole run: one scripted
// proposer per `makeLlmProposer()` instance, so the loop sees invalid -> low-score -> valid and
// converges in 3 iterations (well inside the default cap of 5), whether no key is set or a key
// is set but the provider rejects the call (e.g. a retired model ID). No test touches the network:
// `fetch` is stubbed in every case.

import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExperienceBuffer } from "./buffer.ts";
import { runReasoningLoop } from "./loop.ts";
import { makeLlmProposer } from "./propose.ts";
import { dispatch, REQUIRED_TOOLS } from "./tools.ts";

const realFetch = globalThis.fetch;
const savedKey = process.env.OPENROUTER_API_KEY;
const savedModel = process.env.OPENROUTER_MODEL;
let fetchCalls: string[];

function stubFetch(respond: () => Response): void {
  globalThis.fetch = (async (input: string | URL | Request) => {
    fetchCalls.push(String(input instanceof Request ? input.url : input));
    return respond();
  }) as typeof fetch;
}

function newBuffer(): ExperienceBuffer {
  return new ExperienceBuffer(32, join(mkdtempSync(join(tmpdir(), "ch07-propose-")), "b.json"));
}

function run(propose: ReturnType<typeof makeLlmProposer>) {
  return runReasoningLoop("test goal", {
    propose,
    dispatch,
    buffer: newBuffer(),
    required: [...REQUIRED_TOOLS],
  });
}

beforeEach(() => {
  fetchCalls = [];
});

afterEach(() => {
  globalThis.fetch = realFetch;
  if (savedKey === undefined) delete process.env.OPENROUTER_API_KEY;
  else process.env.OPENROUTER_API_KEY = savedKey;
  if (savedModel === undefined) delete process.env.OPENROUTER_MODEL;
  else process.env.OPENROUTER_MODEL = savedModel;
});

describe("§7.11 LLM proposer fallback (one scripted proposer per run)", () => {
  test("no key set: converges in 3 iterations with the default cap and never calls fetch", async () => {
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OPENROUTER_MODEL;
    stubFetch(() => {
      throw new Error("network must not be used without a key");
    });
    const result = await run(makeLlmProposer());
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(3);
    expect(fetchCalls).toEqual([]);
    console.log("  ✓ keyless run converges in 3 iterations, no network");
  });

  test("key set + retired model (provider 404): falls back statefully and converges in 3", async () => {
    stubFetch(
      () =>
        new Response(JSON.stringify({ error: { message: "model not found" } }), {
          status: 404,
          headers: { "content-type": "application/json" },
        }),
    );
    const result = await run(makeLlmProposer("fake", "retired/model"));
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(3);
    expect(fetchCalls.length).toBe(3); // one live attempt per proposal, each one rejected
    console.log("  ✓ retired-model 4xx falls back and still converges in 3 iterations");
  });

  test("key set + unparseable reply or network error: same stateful fallback", async () => {
    stubFetch(() => new Response(JSON.stringify({ choices: [{ message: { content: "not json" } }] })));
    const garbled = await run(makeLlmProposer("fake", "some/model"));
    expect(garbled.ok).toBe(true);
    expect(garbled.iterations).toBe(3);

    stubFetch(() => {
      throw new TypeError("fetch failed");
    });
    const offline = await run(makeLlmProposer("fake", "some/model"));
    expect(offline.ok).toBe(true);
    expect(offline.iterations).toBe(3);
    console.log("  ✓ bad JSON and network errors fall back statefully too");
  });

  test("each proposer instance is a fresh run (starts again at plan 1)", async () => {
    delete process.env.OPENROUTER_API_KEY;
    const first = await run(makeLlmProposer());
    const second = await run(makeLlmProposer());
    expect(first.iterations).toBe(3);
    expect(second.iterations).toBe(3);
    console.log("  ✓ fallback state is per run, not global");
  });
});
