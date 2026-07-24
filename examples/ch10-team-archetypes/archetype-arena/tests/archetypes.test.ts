/**
 * The load-bearing invariant of each archetype, driven by scripted MockLlm.
 */
import { test, expect, describe } from "bun:test";
import { MockLlm } from "../src/llm.ts";
import { MetricsCollector } from "../src/metrics.ts";
import { FakeClock } from "../src/trace.ts";
import { TICKETS } from "../src/tickets.ts";
import { runHierarchical, hierarchicalScript } from "../src/archetypes/hierarchical.ts";
import { runConsensus, consensusScript, tallyVote } from "../src/archetypes/consensus.ts";
import { runRoundRobin, dispatch, roundRobinScript } from "../src/archetypes/round-robin.ts";
import {
  runBlackboard,
  blackboardScript,
  blackboardTimeoutScript,
  MAX_ROUNDS,
} from "../src/archetypes/blackboard.ts";

const clock = () => new FakeClock([0, 1]);
const collector = (name: string) => new MetricsCollector(name, clock());

describe("consensus — voting", () => {
  test("tallyVote: strict plurality wins, a full split ties (null)", () => {
    expect(tallyVote(["account", "account", "account"]).winner).toBe("account");
    expect(tallyVote(["retention", "retention", "billing"]).winner).toBe("retention");
    expect(tallyVote(["account", "technical", "billing"]).winner).toBeNull(); // 3-way tie
  });

  test("3-way tie routes through one moderator call, which sets the category", async () => {
    const script = [
      JSON.stringify({ ticketId: "T1", category: "account", priority: 1, draftReply: "a" }),
      JSON.stringify({ ticketId: "T1", category: "technical", priority: 1, draftReply: "b" }),
      JSON.stringify({ ticketId: "T1", category: "billing", priority: 1, draftReply: "c" }),
      JSON.stringify({ category: "billing" }), // moderator breaks the tie
    ];
    const m = collector("consensus");
    const res = await runConsensus(new MockLlm(script), [TICKETS[0]!], m);
    expect(res.resolutions).toHaveLength(1);
    expect(res.resolutions[0]!.category).toBe("billing");
    // three proposals (resolve) + one moderator (coord)
    const snap = m.snapshot();
    expect(snap.resolveCalls).toBe(3);
    expect(snap.coordCalls).toBe(1);
  });

  test("clear majorities resolve all four tickets with no moderator", async () => {
    const m = collector("consensus");
    const res = await runConsensus(new MockLlm(consensusScript()), TICKETS, m);
    expect(res.resolutions.map((r) => r.ticketId)).toEqual(["T1", "T2", "T3", "T4"]);
    expect(m.snapshot().coordCalls).toBe(0);
    expect(m.snapshot().resolveCalls).toBe(12);
  });
});

describe("round-robin — dispatcher", () => {
  test("deterministic rotation: T1..T4 → W1, W2, W3, W1 (no LLM in dispatch)", () => {
    const assigned = dispatch(TICKETS, 3);
    expect(assigned.map((a) => a.worker)).toEqual([0, 1, 2, 0]);
    expect(assigned.map((a) => a.ticket.id)).toEqual(["T1", "T2", "T3", "T4"]);
  });

  test("run resolves every ticket with zero coordination calls", async () => {
    const m = collector("round-robin");
    const res = await runRoundRobin(new MockLlm(roundRobinScript()), TICKETS, m);
    expect(res.resolutions.map((r) => r.ticketId).sort()).toEqual(["T1", "T2", "T3", "T4"]);
    expect(m.snapshot().coordCalls).toBe(0);
    expect(m.snapshot().llmCalls).toBe(4);
    // T1 and T4 both handled by worker-1 (the rotation)
    const byId = Object.fromEntries(res.resolutions.map((r) => [r.ticketId, r.handledBy]));
    expect(byId["T1"]).toBe("worker-1");
    expect(byId["T4"]).toBe("worker-1");
  });
});

describe("blackboard — peer-to-peer", () => {
  test("terminates on an empty board with nothing unclaimed", async () => {
    const m = collector("blackboard");
    const res = await runBlackboard(new MockLlm(blackboardScript()), TICKETS, m);
    expect(res.unclaimed).toEqual([]);
    expect(res.resolutions).toHaveLength(4);
    // 4 rounds x 4 bids = 16 coordination calls, 4 resolutions
    expect(m.snapshot().coordCalls).toBe(16);
    expect(m.snapshot().resolveCalls).toBe(4);
  });

  test("hard-stops at MAX_ROUNDS and reports every ticket unclaimed when no one bids", async () => {
    const ids = TICKETS.map((t) => t.id);
    const m = collector("blackboard");
    const res = await runBlackboard(new MockLlm(blackboardTimeoutScript(ids)), TICKETS, m);
    expect(res.resolutions).toHaveLength(0);
    expect(res.unclaimed.sort()).toEqual(["T1", "T2", "T3", "T4"]);
    // MAX_ROUNDS rounds, each with 4 bids, no resolutions
    expect(m.snapshot().coordCalls).toBe(MAX_ROUNDS * 4);
    expect(m.snapshot().resolveCalls).toBe(0);
  });
});

describe("hierarchical — boss-worker", () => {
  test("routing follows the supervisor's classification, not the ticket text", async () => {
    // Supervisor deliberately files T1 (a password ticket) as billing.
    const script = [
      JSON.stringify({ category: "billing", priority: 2 }),
      JSON.stringify({ ticketId: "T1", category: "billing", priority: 2, draftReply: "routed" }),
      JSON.stringify({ approved: true }),
    ];
    const m = collector("hierarchical");
    const res = await runHierarchical(new MockLlm(script), [TICKETS[0]!], m);
    expect(res.resolutions[0]!.handledBy).toBe("billing-specialist");
    expect(res.resolutions[0]!.category).toBe("billing");
  });

  test("each ticket routes to its matching specialist and the supervisor QAs every one", async () => {
    const m = collector("hierarchical");
    const res = await runHierarchical(new MockLlm(hierarchicalScript()), TICKETS, m);
    const byId = Object.fromEntries(res.resolutions.map((r) => [r.ticketId, r.handledBy]));
    expect(byId["T1"]).toBe("account-specialist");
    expect(byId["T2"]).toBe("tech-specialist");
    expect(byId["T3"]).toBe("billing-specialist");
    expect(byId["T4"]).toBe("retention-specialist");
    // per ticket: classify + QA are coordination (2 x 4 = 8), one resolve each (4)
    expect(m.snapshot().coordCalls).toBe(8);
    expect(m.snapshot().resolveCalls).toBe(4);
  });
});

describe("ACI boundary coercion (live-robustness regression)", () => {
  // Live models occasionally stringify numeric fields; agent.ts coerces the
  // known numeric keys (priority, confidence) before schema validation.
  test('a stringified priority ("2") passes the closed 1|2|3 schema in one call', async () => {
    const { makeAgent } = await import("../src/agent.ts");
    const { TicketResolution } = await import("../src/tickets.ts");
    const llm = new MockLlm([
      '{"ticketId":"T1","category":"account","priority":"2","draftReply":"Reset link sent."}',
    ]);
    const agent = makeAgent("coercion-probe", "irrelevant", llm);
    const res = await agent.ask("resolve T1", TicketResolution);
    expect(res.calls).toBe(1); // no retry needed — coercion handled it
    expect(res.value.priority).toBe(2);
  });
});
