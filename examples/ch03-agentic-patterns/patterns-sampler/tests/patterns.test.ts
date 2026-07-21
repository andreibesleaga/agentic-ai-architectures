/**
 * One deterministic invariant block per pattern (§2 "ch03 tests"). Every run is
 * MockLlm-driven with a FakeClock and a silent tracer — no network, no wall
 * clock. These are the load-bearing behaviours each pattern must preserve.
 */
import { describe, expect, test } from "bun:test";
import { MockLlm } from "../src/llm.ts";
import { FakeClock } from "../src/trace.ts";

import * as loop from "../src/patterns/01-five-step-loop.ts";
import * as reflection from "../src/patterns/02-reflection.ts";
import * as tools from "../src/patterns/03-tool-use.ts";
import * as planning from "../src/patterns/04-planning-dag.ts";
import * as supervisor from "../src/patterns/05-supervisor-team.ts";
import * as evalopt from "../src/patterns/06-evaluator-optimizer.ts";
import * as routing from "../src/patterns/07-dynamic-routing.ts";
import * as handoff from "../src/patterns/08-handoff-swarm.ts";

const opts = () => ({ silent: true as const, clock: new FakeClock() });

describe("01 five-step loop", () => {
  test("terminates with all cells clean in <= 10 iterations", async () => {
    const r = await loop.run(new MockLlm(loop.script), opts());
    expect(r.data.clean).toBe(true);
    expect(r.data.env.dirty.some(Boolean)).toBe(false);
    expect(r.data.iterations).toBeLessThanOrEqual(10);
  });

  test("applyAction cleans only dirty cells (pure helper)", () => {
    const env: loop.Env = { pos: 1, dirty: [false, true, false] };
    expect(loop.applyAction(env, "clean")).toMatch(/cleaned 1/);
    expect(loop.isDone(env)).toBe(true);
  });
});

describe("02 reflection", () => {
  test("returns once the critic score crosses the threshold", async () => {
    const r = await reflection.run(new MockLlm(reflection.script), opts());
    expect(r.data.hitThreshold).toBe(true);
    expect(r.data.drafts.at(-1)!.score).toBeGreaterThanOrEqual(reflection.THRESHOLD);
  });

  test("falls back to best-of-N when the pass cap is hit", async () => {
    // three drafts, all below threshold; the middle one scores highest.
    const capScript = [
      "draft one",
      '{"score":55,"notes":"weak"}',
      "draft two",
      '{"score":60,"notes":"better"}',
      "draft three",
      '{"score":40,"notes":"worse"}',
    ];
    const r = await reflection.run(new MockLlm(capScript), opts());
    expect(r.data.hitThreshold).toBe(false);
    expect(r.data.final).toBe("draft two");
    expect(reflection.bestOf(r.data.drafts).score).toBe(60);
  });
});

describe("03 tool use & ACI", () => {
  test("invalid args error is fed back, valid retry produces the answer", async () => {
    const r = await tools.run(new MockLlm(tools.script), opts());
    expect(r.data.sawError).toBe(true);
    expect(r.data.answer).toContain("2116800");
    expect(r.data.toolCalls).toBe(2); // one invalid, one valid
  });

  test("callTool rejects mistyped args and runs valid ones (pure boundary)", () => {
    const bad = tools.callTool("convert_units", { weeks: "3.5" });
    expect(bad.isError).toBe(true);
    const good = tools.callTool("convert_units", { weeks: 3.5 });
    expect(good).toEqual({ isError: false, value: "2116800" });
  });
});

describe("04 planning / DAG", () => {
  test("respects topological order and replans exactly once", async () => {
    const r = await planning.run(new MockLlm(planning.script), opts());
    expect(r.data.replans).toBe(1);
    const { order } = r.data;
    const dIdx = order.indexOf("D");
    expect(dIdx).toBeGreaterThan(order.indexOf("A"));
    expect(dIdx).toBeGreaterThan(order.indexOf("B"));
    expect(dIdx).toBeGreaterThan(order.indexOf("C"));
    expect(r.data.done.D).toMatch(/indoor|Museum/i); // swapped to museums
  });

  test("readySet only returns steps whose deps are done (pure)", () => {
    const steps: planning.PlanStep[] = [
      { id: "A", deps: [], kind: "flights" },
      { id: "D", deps: ["A"], kind: "itinerary-outdoor" },
    ];
    expect(planning.readySet(steps, new Set()).map((s) => s.id)).toEqual(["A"]);
    expect(planning.readySet(steps, new Set(["A"])).map((s) => s.id)).toEqual(["D"]);
  });
});

describe("05 supervisor team", () => {
  test("calls all three roles and returns exactly 3 bullets", async () => {
    const r = await supervisor.run(new MockLlm(supervisor.script), opts());
    expect(r.data.rolesCalled).toEqual(["researcher", "writer", "editor"]);
    expect(r.data.bullets).toHaveLength(3);
    expect(supervisor.validateBullets(r.data.bullets)).toBe(true);
  });
});

describe("06 evaluator-optimizer", () => {
  test("accepts once the evaluator crosses the threshold", async () => {
    const r = await evalopt.run(new MockLlm(evalopt.script), opts());
    expect(r.data.accepted).toBe(true);
    expect(r.data.attempts.at(-1)!.score).toBeGreaterThanOrEqual(evalopt.THRESHOLD);
  });

  test("stops on oscillation and returns the best draft", async () => {
    const osc = [
      "tag A",
      '{"score":80,"rubric":{"concise":true,"mentionsCoding":true,"humor":false},"notes":"a"}',
      "tag B",
      '{"score":70,"rubric":{"concise":true,"mentionsCoding":false,"humor":false},"notes":"b"}',
      "tag C",
      '{"score":60,"rubric":{"concise":false,"mentionsCoding":false,"humor":false},"notes":"c"}',
    ];
    const r = await evalopt.run(new MockLlm(osc), opts());
    expect(r.data.stoppedOnOscillation).toBe(true);
    expect(r.data.accepted).toBe(false);
    expect(r.data.final).toBe("tag A"); // highest score = 80
    expect(evalopt.isOscillating([80, 70, 60])).toBe(true);
    expect(evalopt.isOscillating([80, 70])).toBe(false);
  });
});

describe("07 dynamic routing", () => {
  test("maps all three difficulties and reports one row per task", async () => {
    const r = await routing.run(new MockLlm(routing.script), opts());
    expect(r.data.rows).toHaveLength(3);
    expect(r.data.rows.map((x) => x.difficulty)).toEqual(["trivial", "standard", "hard"]);
    // three distinct model tiers were used
    expect(new Set(r.data.rows.map((x) => x.model)).size).toBe(3);
    // latency comes from the injected FakeClock (fixed step), never the wall clock
    expect(r.data.rows.every((x) => x.latencyMs === 10)).toBe(true);
  });

  test("routeFor maps each difficulty to a distinct tier (pure)", () => {
    const map = [routing.routeFor("trivial"), routing.routeFor("standard"), routing.routeFor("hard")];
    expect(new Set(map).size).toBe(3);
  });
});

describe("08 handoff / swarm", () => {
  test("chains sales -> tech -> billing and blocks the ping-pong", async () => {
    const r = await handoff.run(new MockLlm(handoff.script), opts());
    expect(r.data.handledBy).toEqual(["sales", "tech", "billing"]);
    expect(r.data.successfulHandoffs).toBe(2);
    expect(r.data.blockedHandoffs).toBe(1);
  });

  test("canHandoff blocks a target seen in the last two turns (pure)", () => {
    expect(handoff.canHandoff("tech", ["tech", "billing"])).toBe(false);
    expect(handoff.canHandoff("sales", ["tech", "billing"])).toBe(true);
  });
});
