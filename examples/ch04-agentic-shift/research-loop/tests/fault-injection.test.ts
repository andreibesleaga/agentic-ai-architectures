/**
 * Fault-injection tests for src/loop.ts.
 *
 * A stub client (tests/support/fault-stub.ts) fails one model call on purpose.
 * Each test says what runLoop does today: returns an answer or lets an error
 * reach the caller. No network, no API key, no clock.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import { runLoop, resetClient, setClient, setClock, resetClock } from "../src/loop.ts";
import { loadCheckpoint } from "../src/checkpoint.ts";
import { OK_TEXT, faultyClient, seededSchedule } from "./support/fault-stub.ts";
import type { Entry } from "./support/fault-stub.ts";

let tmpDir: string;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "rl-fault-"));
  process.env.CHECKPOINT_DIR = tmpDir;
  setClock(() => 0);
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  delete process.env.CHECKPOINT_DIR;
  rmSync(tmpDir, { recursive: true, force: true });
  vi.restoreAllMocks();
  resetClock();
  resetClient();
});

function start(thread: string, schedule: Entry[]) {
  const client = faultyClient(schedule);
  setClient(client);
  return { client, run: () => runLoop(thread, "Find the facts") };
}

describe("runLoop under injected model faults", () => {
  it("baseline: with no fault the loop returns the answer after one model call", async () => {
    const { client, run } = start("f-none", []);
    expect(await run()).toBe(OK_TEXT);
    expect(client.served).toEqual(["ok"]);
  });

  it("call_error: the provider error reaches the caller and nothing is saved", async () => {
    const { client, run } = start("f-call-error", ["call_error"]);
    await expect(run()).rejects.toThrow("injected: provider error");
    expect(client.served).toEqual(["call_error"]);
    expect(loadCheckpoint("f-call-error").messages).toEqual([]);
  });

  it("timeout: the timeout error reaches the caller, with no retry", async () => {
    const { client, run } = start("f-timeout", ["timeout"]);
    const err = await run().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Anthropic.APIConnectionTimeoutError);
    expect(client.served).toEqual(["timeout"]);
  });

  it("rate_limit: the 429 error reaches the caller and the loop does not wait or retry", async () => {
    const { client, run } = start("f-rate-limit", ["rate_limit"]);
    const err = await run().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Anthropic.RateLimitError);
    expect((err as InstanceType<typeof Anthropic.RateLimitError>).status).toBe(429);
    expect(client.served).toEqual(["rate_limit"]);
  });

  it("truncated: the cut-off text is returned as the answer; the stop reason is not checked", async () => {
    const { run } = start("f-truncated", ["truncated"]);
    const answer = await run();
    expect(answer.length).toBeGreaterThan(0);
    expect(answer.length).toBeLessThan(OK_TEXT.length);
    expect(OK_TEXT.startsWith(answer)).toBe(true);
  });

  it("invalid_json: a reply with no content block gives an empty answer, with no error", async () => {
    const { run } = start("f-invalid-json", ["invalid_json"]);
    expect(await run()).toBe("");
  });

  it("wrong_shape: a tool call with a non-string query throws a ZodError and no search runs", async () => {
    const { client, run } = start("f-wrong-shape", ["wrong_shape"]);
    await expect(run()).rejects.toBeInstanceOf(ZodError);
    expect(client.served).toEqual(["wrong_shape"]);
  });

  it("empty: an empty reply is returned as an empty answer, with no error", async () => {
    const { run } = start("f-empty", ["empty"]);
    expect(await run()).toBe("");
  });

  it("noisy: a reply wrapped in prose and a code fence is returned unchanged", async () => {
    const { run } = start("f-noisy", ["noisy"]);
    const answer = await run();
    expect(answer).toContain("```");
    expect(answer).toContain(OK_TEXT);
    expect(answer.startsWith("Sure, here is the result:")).toBe(true);
  });

  it("after a failed call the same thread can be run again and then finishes", async () => {
    const { client, run } = start("f-rerun", ["call_error"]);
    await expect(run()).rejects.toThrow("injected: provider error");
    expect(await run()).toBe(OK_TEXT);
    expect(client.served).toEqual(["call_error", "ok"]);
  });

});

describe("seededSchedule", () => {
  it("gives the same schedule for the same seed", () => {
    expect(seededSchedule(7, 20, 0.3)).toEqual(seededSchedule(7, 20, 0.3));
  });

  it("gives different schedules for different seeds", () => {
    expect(seededSchedule(7, 40, 0.3)).not.toEqual(seededSchedule(8, 40, 0.3));
  });

  it("uses the shared generator: first entries for seed 1 are fixed", () => {
    // state1 = (1103515245 * 1 + 12345) mod 2^31 = 1103527590 (u = 0.514 >= 0.3, so ok)
    expect(seededSchedule(1, 1, 0.3)).toEqual(["ok"]);
    // rate 1 faults every call: faults[state mod 8], state1 mod 8 = 6 -> "empty"
    expect(seededSchedule(1, 1, 1)).toEqual(["empty"]);
  });
});
