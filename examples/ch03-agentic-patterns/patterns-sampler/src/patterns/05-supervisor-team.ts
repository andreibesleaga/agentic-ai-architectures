/**
 * 05 · Multi-Agent Collaboration, vertical (§3.3.4)
 *
 * Scenario: "produce a 3-bullet explainer on MCP." A supervisor decomposes the
 * job and delegates down a chain of role-specialised agents — researcher →
 * writer → editor (each a role system-prompt over the SAME Llm) — then stitches
 * their reports back into the final answer. The trace shows delegation going
 * down and reports coming up: the debuggability argument for going vertical
 * first.
 *
 * ── Logical schema ─────────────────────────────────────────────────────────
 * Flow:  supervisor ─delegate▼─▶ researcher ─facts▲─▶ writer ─bullets▲─▶
 *        editor ─bullets▲─▶ supervisor QA(validateBullets) ─▶ assemble
 *        (strictly sequential; each report feeds the next role's user prompt)
 * State: rolesCalled[] · facts[] · draft.bullets[] · edited.bullets[]
 * Decisions:
 *   any role parseJson fail → throw (fail loud)
 *   validateBullets         → exactly 3 non-empty bullets, else contract ✗
 */
import { type Llm, parseJson } from "../llm.ts";
import { z } from "zod";
import { type PatternResult, type RunOpts, runtime } from "./common.ts";

const FactsSchema = z.object({ facts: z.array(z.string()).min(1) });
const BulletsSchema = z.object({ bullets: z.array(z.string()) });

const ROLES = {
  researcher:
    'You are a researcher. Gather key facts about the topic. Reply ONLY JSON {"facts":string[]} with 3 facts.',
  writer:
    'You are a writer. Turn the given facts into exactly 3 crisp bullets. Reply ONLY JSON {"bullets":string[]}.',
  editor:
    'You are an editor. Tighten each bullet to one sentence, keep exactly 3. Reply ONLY JSON {"bullets":string[]}.',
} as const;

export const script: string[] = [
  // researcher
  '{"facts":["MCP is an open protocol connecting LLM apps to tools and data","It uses a client-server model that standardises the tool/resource boundary","Introduced by Anthropic in 2024, it saw broad multi-vendor adoption"]}',
  // writer
  '{"bullets":["MCP is an open standard that lets LLM apps reach tools and data through one protocol.","Its client-server model means any compliant server plugs into any compliant client.","Introduced by Anthropic in 2024, MCP now has wide multi-vendor support."]}',
  // editor
  '{"bullets":["MCP is an open standard connecting LLM apps to tools and data via one protocol.","Its client-server design lets any compliant server plug into any compliant client.","Introduced by Anthropic in 2024, MCP now enjoys broad multi-vendor support."]}',
];

/** Enforce the supervisor's contract: exactly 3 non-empty bullets. Pure. */
export function validateBullets(bullets: string[]): boolean {
  return bullets.length === 3 && bullets.every((b) => b.trim().length > 0);
}

export async function run(
  llm: Llm,
  opts?: RunOpts,
): Promise<PatternResult<{ bullets: string[]; rolesCalled: string[] }>> {
  const { tracer } = runtime(opts);
  const topic = "the Model Context Protocol (MCP)";
  const rolesCalled: string[] = [];

  tracer.trace("supervisor", `decompose: research -> write -> edit "${topic}"`);

  // 1. delegate down to the researcher
  tracer.trace("delegate →", "researcher");
  const rRes = await llm.complete({ system: ROLES.researcher, user: `Topic: ${topic}`, json: true });
  rolesCalled.push("researcher");
  const facts = parseJson(FactsSchema, rRes.text);
  if (!facts.ok) throw new Error(`researcher: ${facts.error}`);
  tracer.trace("report ↑", { from: "researcher", facts: facts.value.facts.length });

  // 2. delegate down to the writer
  tracer.trace("delegate →", "writer");
  const wRes = await llm.complete({
    system: ROLES.writer,
    user: `Facts:\n- ${facts.value.facts.join("\n- ")}`,
    json: true,
  });
  rolesCalled.push("writer");
  const draft = parseJson(BulletsSchema, wRes.text);
  if (!draft.ok) throw new Error(`writer: ${draft.error}`);
  tracer.trace("report ↑", { from: "writer", bullets: draft.value.bullets.length });

  // 3. delegate down to the editor
  tracer.trace("delegate →", "editor");
  const eRes = await llm.complete({
    system: ROLES.editor,
    user: `Bullets:\n- ${draft.value.bullets.join("\n- ")}`,
    json: true,
  });
  rolesCalled.push("editor");
  const edited = parseJson(BulletsSchema, eRes.text);
  if (!edited.ok) throw new Error(`editor: ${edited.error}`);
  tracer.trace("report ↑", { from: "editor", bullets: edited.value.bullets.length });

  // supervisor stitches and QA-checks the contract
  const bullets = edited.value.bullets;
  tracer.trace("supervisor", validateBullets(bullets) ? "assembled 3 bullets ✓" : "contract failed ✗");
  for (const b of bullets) tracer.trace("bullet", b);

  return {
    title: "05 · Supervisor team (§3.3.4)",
    summary: `assembled ${bullets.length}-bullet explainer via ${rolesCalled.join(" → ")}`,
    lines: tracer.lines,
    calls: rolesCalled.length,
    data: { bullets, rolesCalled },
  };
}
