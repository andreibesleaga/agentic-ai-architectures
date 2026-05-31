import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";
import { writeReflection, type Reflection } from "../src/reflection.ts";

describe("writeReflection", () => {
  let tmp: string;
  let p: string;

  beforeEach(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), "reflection-"));
    p = path.join(tmp, "reflections.jsonl");
  });

  afterEach(async () => {
    await fs.rm(tmp, { recursive: true, force: true });
  });

  it("appends a single valid JSONL line", async () => {
    await writeReflection(p, {
      goal: "test",
      reason: "iteration-cap",
      iterations: 5,
      trace: [{ rejected: "schema" }],
    });

    const raw = await fs.readFile(p, "utf-8");
    const lines = raw.trim().split("\n");
    expect(lines.length).toBe(1);
    const r = JSON.parse(lines[0]!) as Reflection;
    expect(r.goal).toBe("test");
    expect(r.reason).toBe("iteration-cap");
    expect(r.iterations).toBe(5);
    expect(r.trace).toEqual([{ rejected: "schema" }]);
    expect(typeof r.at).toBe("string");
    expect(new Date(r.at).toISOString()).toBe(r.at);
  });

  it("appends on repeat call (Experience Buffer is append-only)", async () => {
    await writeReflection(p, {
      goal: "a",
      reason: "iteration-cap",
      iterations: 1,
      trace: [],
    });
    await writeReflection(p, {
      goal: "b",
      reason: "budget-exhausted",
      iterations: 2,
      trace: [],
    });
    const lines = (await fs.readFile(p, "utf-8")).trim().split("\n");
    expect(lines.length).toBe(2);
    expect(JSON.parse(lines[0]!).goal).toBe("a");
    expect(JSON.parse(lines[1]!).goal).toBe("b");
  });
});
