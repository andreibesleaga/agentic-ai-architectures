/**
 * Unit tests for src/checkpoint.ts
 *
 * CHECKPOINT_DIR is read lazily (function call, not module-level const),
 * so we can set process.env.CHECKPOINT_DIR before the first call and have
 * each test operate in its own isolated tmp directory.
 */

import { existsSync, mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { loadCheckpoint, saveCheckpoint } from "../src/checkpoint.ts";
import type { Checkpoint } from "../src/checkpoint.ts";

let tmpDir: string;

beforeEach(() => {
  tmpDir = mkdtempSync(join(tmpdir(), "rl-ck-"));
  process.env.CHECKPOINT_DIR = tmpDir;
});

afterEach(() => {
  delete process.env.CHECKPOINT_DIR;
  rmSync(tmpDir, { recursive: true, force: true });
});

// ── loadCheckpoint ────────────────────────────────────────────────────────────

describe("loadCheckpoint", () => {
  it("returns a fresh empty checkpoint for an unknown threadId", () => {
    const ck = loadCheckpoint("new-thread");
    expect(ck).toEqual({ threadId: "new-thread", messages: [], iter: 0 });
  });

  it("returns the persisted checkpoint when a file exists", () => {
    const saved: Checkpoint = {
      threadId: "existing",
      messages: [{ role: "user", content: "hello" }],
      iter: 3,
    };
    saveCheckpoint(saved);
    const loaded = loadCheckpoint("existing");
    expect(loaded).toEqual(saved);
  });

  it("round-trips messages array with multiple entries intact", () => {
    const ck: Checkpoint = {
      threadId: "roundtrip",
      messages: [
        { role: "user", content: "q1" },
        { role: "assistant", content: [{ type: "text", text: "a1" }] },
        { role: "user", content: "q2" },
      ],
      iter: 2,
    };
    saveCheckpoint(ck);
    expect(loadCheckpoint("roundtrip")).toEqual(ck);
  });

  it("uses threadId as the filename key (different ids → different files)", () => {
    saveCheckpoint({ threadId: "alpha", messages: [], iter: 1 });
    saveCheckpoint({ threadId: "beta", messages: [], iter: 9 });
    expect(loadCheckpoint("alpha").iter).toBe(1);
    expect(loadCheckpoint("beta").iter).toBe(9);
  });
});

// ── saveCheckpoint ────────────────────────────────────────────────────────────

describe("saveCheckpoint", () => {
  it("writes valid JSON to disk", () => {
    const ck: Checkpoint = { threadId: "disk-test", messages: [], iter: 0 };
    saveCheckpoint(ck);
    const raw = readFileSync(join(tmpDir, "disk-test.json"), "utf8");
    expect(() => JSON.parse(raw)).not.toThrow();
    expect(JSON.parse(raw)).toEqual(ck);
  });

  it("overwrites an existing checkpoint with updated state", () => {
    const id = "overwrite-me";
    saveCheckpoint({ threadId: id, messages: [], iter: 0 });
    saveCheckpoint({ threadId: id, messages: [{ role: "user", content: "x" }], iter: 1 });
    const ck = loadCheckpoint(id);
    expect(ck.iter).toBe(1);
    expect(ck.messages).toHaveLength(1);
  });

  it("creates the checkpoint directory if it does not exist", () => {
    // Point at a sub-directory that definitely doesn't exist yet
    const nested = join(tmpDir, "deep", "nested");
    process.env.CHECKPOINT_DIR = nested;
    expect(() =>
      saveCheckpoint({ threadId: "mkdir-test", messages: [], iter: 0 })
    ).not.toThrow();
    const loaded = loadCheckpoint("mkdir-test");
    expect(loaded.iter).toBe(0);
  });

  it("stores iter value faithfully across save/load cycle", () => {
    for (const iter of [0, 1, 5, 6]) {
      saveCheckpoint({ threadId: `iter-${iter}`, messages: [], iter });
      expect(loadCheckpoint(`iter-${iter}`).iter).toBe(iter);
    }
  });
});

// ── thread id check ───────────────────────────────────────────────────────────

describe("thread id", () => {
  it.each(["../escape", "a/b", "a.b", "", "x".repeat(65), "with space"])(
    "rejects %j before any file is touched",
    (id) => {
      const dir = join(tmpDir, "checkpoints");
      process.env.CHECKPOINT_DIR = dir;
      expect(() => loadCheckpoint(id)).toThrow("Invalid thread id");
      expect(() => saveCheckpoint({ threadId: id, messages: [], iter: 0 })).toThrow("Invalid thread id");
      expect(existsSync(dir)).toBe(false); // not even the directory is created
    },
  );

  it("accepts a UUID and a 64-character id", () => {
    expect(() => loadCheckpoint("123e4567-e89b-12d3-a456-426614174000")).not.toThrow();
    expect(() => loadCheckpoint("a".repeat(64))).not.toThrow();
  });
});
