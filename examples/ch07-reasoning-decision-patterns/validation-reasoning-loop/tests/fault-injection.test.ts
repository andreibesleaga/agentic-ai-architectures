// Fault-injection tests for the plan proposer (src/propose.ts) inside the loop (src/loop.ts).
//
// A stub `fetch` (tests/support/fault-stub.ts) fails one provider call on purpose. Each test says
// what the proposer and loop do today. No network, no API key, no clock.

import { describe, test, expect, afterEach } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExperienceBuffer } from "../src/buffer.ts";
import { runReasoningLoop } from "../src/loop.ts";
import { makeLlmProposer } from "../src/propose.ts";
import { dispatch, REQUIRED_TOOLS } from "../src/tools.ts";
import { faultyFetch, seededSchedule, type Entry } from "./support/fault-stub.ts";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

async function runWith(schedule: Entry[]) {
  const stub = faultyFetch(schedule);
  globalThis.fetch = stub;
  const buffer = new ExperienceBuffer(32, join(mkdtempSync(join(tmpdir(), "ch07-fault-")), "b.json"));
  const result = await runReasoningLoop("test goal", {
    propose: makeLlmProposer("fake-key", "some/model"),
    dispatch,
    buffer,
    required: [...REQUIRED_TOOLS],
  });
  return { result, served: stub.served };
}

describe("validation reasoning loop under injected provider faults", () => {
  test("baseline: with no fault the first plan passes in one iteration and one call", async () => {
    const { result, served } = await runWith([]);
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(1);
    expect(served).toEqual(["ok"]);
  });

  test("call_error: the failed call is caught, the scripted fallback is used, the loop still finishes", async () => {
    const { result, served } = await runWith(["call_error"]);
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(2); // scripted plan 1 is invalid, then the provider answers
    expect(served).toEqual(["call_error", "ok"]);
  });

  test("timeout: a timeout error is treated like any failed call: fallback, then the loop finishes", async () => {
    const { result, served } = await runWith(["timeout"]);
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(2);
    expect(served).toEqual(["timeout", "ok"]);
  });

  test("rate_limit: a 429 is not retried or waited for; the scripted fallback is used and the loop finishes", async () => {
    const { result, served } = await runWith(["rate_limit"]);
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(2);
    expect(served).toEqual(["rate_limit", "ok"]);
  });

  test("truncated: a reply cut off mid-JSON does not parse; the fallback is used and the loop finishes", async () => {
    const { result, served } = await runWith(["truncated"]);
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(2);
    expect(served).toEqual(["truncated", "ok"]);
  });

  test("invalid_json: text that is not JSON gives the fallback and the loop finishes", async () => {
    const { result, served } = await runWith(["invalid_json"]);
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(2);
    expect(served).toEqual(["invalid_json", "ok"]);
  });

  test("wrong_shape: JSON of the wrong shape is rejected as schema-invalid and the loop asks again", async () => {
    const { result, served } = await runWith(["wrong_shape"]);
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(2);
    expect(served).toEqual(["wrong_shape", "ok"]); // the scripted fallback was not needed
  });

  test("empty: an empty reply does not parse; the fallback is used and the loop finishes", async () => {
    const { result, served } = await runWith(["empty"]);
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(2);
    expect(served).toEqual(["empty", "ok"]);
  });

  test("noisy: a valid plan wrapped in prose and a code fence is not parsed; the fallback is used", async () => {
    const { result, served } = await runWith(["noisy"]);
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(2); // the plan inside the fence is thrown away, not extracted
    expect(served).toEqual(["noisy", "ok"]);
  });

  test("a provider that fails on every call still ends: the scripted plans converge in 3 iterations", async () => {
    const { result, served } = await runWith(Array(5).fill("call_error"));
    expect(result.ok).toBe(true);
    expect(result.iterations).toBe(3);
    expect(served).toEqual(["call_error", "call_error", "call_error"]);
  });
});

describe("seededSchedule", () => {
  test("gives the same schedule for the same seed", () => {
    expect(seededSchedule(7, 20, 0.3)).toEqual(seededSchedule(7, 20, 0.3));
  });

  test("gives different schedules for different seeds", () => {
    expect(seededSchedule(7, 40, 0.3)).not.toEqual(seededSchedule(8, 40, 0.3));
  });

  test("uses the shared generator: the first entry for seed 1 is fixed", () => {
    // state1 = (1103515245 * 1 + 12345) mod 2^31 = 1103527590; u = 0.514 >= 0.3, so "ok".
    expect(seededSchedule(1, 1, 0.3)).toEqual(["ok"]);
    // With rate 1 every call is faulted: faults[1103527590 mod 8] = faults[6] = "empty".
    expect(seededSchedule(1, 1, 1)).toEqual(["empty"]);
  });
});
