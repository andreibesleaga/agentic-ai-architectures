// Acceptance criteria from §7.11.1 Table 7-4:
//   (a) Every plan passes through the validator before any tool fires.
//   (b) Failed validation forces a re-proposal up to a deterministic iteration cap.
//   (c) Each step records evidence citations consulted.
//   (d) Rejections and reflections persist into the Chapter 6 Experience Buffer.

import { describe, test, expect, beforeEach } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExperienceBuffer } from "./buffer.ts";
import { runReasoningLoop, validate, score, type Plan, type Step } from "./loop.ts";
import { makeScriptedProposer } from "./propose.ts";
import { dispatch, REQUIRED_TOOLS } from "./tools.ts";

let buffer: ExperienceBuffer;

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), "ch07-test-"));
  buffer = new ExperienceBuffer(32, join(dir, "buffer.json"));
});

describe("§7.11 Validation Reasoning Loop", () => {
  test("(a) the validator gates every step before any tool fires", async () => {
    const dispatched: string[] = [];
    const scripted = makeScriptedProposer(); // returns invalid → low-score → valid
    const result = await runReasoningLoop("test goal", {
      propose: scripted,
      dispatch: async (s) => {
        dispatched.push(s.tool);
        return dispatch(s);
      },
      buffer,
      required: [...REQUIRED_TOOLS],
    });
    // First two scripted plans must be rejected before any tool runs.
    // Only the third (valid) plan's tools should appear in `dispatched`.
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(dispatched).toEqual(result.plan.steps.map((s) => s.tool));
    }
    console.log("  ✓ (a) no tools fired until a plan cleared the validator");
  });

  test("(b) failed validation re-proposes, bounded by maxIter", async () => {
    const result = await runReasoningLoop("test goal", {
      propose: makeScriptedProposer(),
      dispatch,
      buffer,
      required: [...REQUIRED_TOOLS],
      maxIter: 5,
    });
    expect(result.ok).toBe(true);
    // Scripted proposer takes 3 iterations to converge (invalid → low-score → valid).
    expect(result.iterations).toBe(3);

    // With maxIter=2 the loop should give up before reaching the valid plan.
    const buffer2 = new ExperienceBuffer(32, join(mkdtempSync(join(tmpdir(), "ch07-test-")), "b.json"));
    const result2 = await runReasoningLoop("test goal", {
      propose: makeScriptedProposer(),
      dispatch,
      buffer: buffer2,
      required: [...REQUIRED_TOOLS],
      maxIter: 2,
    });
    expect(result2.ok).toBe(false);
    expect(result2.iterations).toBe(2);
    console.log("  ✓ (b) loop re-proposes on rejection and bounds at maxIter");
  });

  test("(c) every step records evidence citations", async () => {
    const result = await runReasoningLoop("test goal", {
      propose: makeScriptedProposer(),
      dispatch,
      buffer,
      required: [...REQUIRED_TOOLS],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      for (const step of result.plan.steps) {
        expect(step.evidence.length).toBeGreaterThanOrEqual(1);
      }
    }
    console.log("  ✓ (c) every executed step has >= 1 evidence citation");
  });

  test("(d) rejections + reflections persist into the Ch6 Experience Buffer", async () => {
    // Force a step-level failure with the "boom" tool.
    const proposer = async (): Promise<unknown> => ({
      steps: [
        { id: "s1", tool: "search", args: { q: "x" }, evidence: ["doc-A"] },
        { id: "s2", tool: "validate-evidence", args: {}, evidence: ["doc-A"] },
        { id: "s3", tool: "boom", args: {}, evidence: ["doc-A"] },
      ],
    });

    const result = await runReasoningLoop("test goal", {
      propose: proposer,
      dispatch,
      buffer,
      required: [...REQUIRED_TOOLS],
    });
    expect(result.ok).toBe(false);

    const reflections = buffer.list();
    expect(reflections.length).toBeGreaterThanOrEqual(1);
    const stepFailure = reflections.find((e) => e.action === "boom");
    expect(stepFailure).toBeDefined();
    expect(stepFailure?.reflection).toContain("intentional failure");
    expect(stepFailure?.priority).toBe(1.0);
    console.log("  ✓ (d) step failure produced a reflection in the Ch6 buffer");

    // Also verify iteration-ceiling failures get written.
    const buffer3 = new ExperienceBuffer(32, join(mkdtempSync(join(tmpdir(), "ch07-test-")), "c.json"));
    await runReasoningLoop("test goal", {
      propose: async () => ({ steps: [{ id: "x", tool: "draft", args: {}, evidence: [] }] }),
      dispatch,
      buffer: buffer3,
      required: [...REQUIRED_TOOLS],
      maxIter: 2,
    });
    const exhausted = buffer3.list().find((e) => e.action === "loop");
    expect(exhausted).toBeDefined();
    expect(exhausted?.reflection).toContain("exhausted");
    console.log("  ✓ (d) iteration-ceiling failure also produced a reflection");
  });

  test("validate() detects missing-evidence / redundant-call / mutual-exclusion", () => {
    const seen = new Set<string>();
    // missing-evidence
    const a: Plan = { steps: [{ id: "a", tool: "t", args: {}, evidence: [] } as Step] };
    expect(validate(a, seen)?.reason).toBe("missing-evidence");
    // redundant-call
    seen.add(`t:{"x":1}`);
    const b: Plan = { steps: [{ id: "b", tool: "t", args: { x: 1 }, evidence: ["e"] }] };
    expect(validate(b, seen)?.reason).toBe("redundant-tool-call");
    // mutual-exclusion (two execute steps)
    const c: Plan = {
      steps: [
        { id: "c1", tool: "execute", args: { target: "a" }, evidence: ["e"] },
        { id: "c2", tool: "execute", args: { target: "b" }, evidence: ["e"] },
      ],
    };
    expect(validate(c, new Set())?.reason).toBe("mutual-exclusion-violated");
    console.log("  ✓ validator catches all three rule classes");
  });

  test("score() requires required-tool coverage", () => {
    const plan: Plan = {
      steps: [
        { id: "a", tool: "search", args: {}, evidence: ["e"] },
        { id: "b", tool: "draft", args: {}, evidence: ["e"] },
      ],
    };
    expect(score(plan, ["search"])).toBe(1);
    expect(score(plan, ["search", "validate-evidence"])).toBe(0.5);
    expect(score(plan, [])).toBe(1);
    console.log("  ✓ scorer reflects required-tool coverage");
  });
});
