# Chapter 3 — Agentic Design Patterns: Pattern Dictionary

Notes for Chapter 3 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

Theory-only chapter — no runnable code. Each pattern below gets a short paragraph, a tiny illustrative snippet, and a one-line ASCII diagram. Snippets won't compile; runnable versions live in later chapters.

### Patterns covered

| # | Pattern | § |
| - | ------- | - |
| 1 | [Five-Step Loop](#321-five-step-loop) | 3.2.1 |
| 2 | [Six Universal Laws](#six-universal-laws) | 3.2.2 |
| 3 | [Context Engineering & Digital Common Sense](#323-context-engineering--digital-common-sense) | 3.2.3 |
| 4 | [Spectrum of Autonomy](#324-spectrum-of-autonomy) | 3.2.4 |
| 5 | [Reflection](#331-reflection) | 3.3.1 |
| 6 | [Tool Use & ACI](#332-tool-use--aci) | 3.3.2 |
| 7 | [Planning](#333-planning) | 3.3.3 |
| 8 | [Multi-Agent Collaboration](#334-multi-agent-collaboration) | 3.3.4 |
| 9 | [Evaluator-Optimizer](#341-evaluator-optimizer) | 3.4.1 |
| 10 | [Dynamic Routing](#342-dynamic-routing) | 3.4.2 |
| 11 | [Handoff / Swarm](#343-handoff--swarm) | 3.4.3 |
| 12 | [Tripartite Framework](#351-tripartite-framework) | 3.5.1 |
| 13 | [Patient Delegation](#352-patient-delegation) | 3.5.2 |
| 14 | [Evaluation-Driven Development](#36-evaluation-driven-development) | 3.6 |

Plus a [bonus catalog](#patterns-from-chapter-13-1311) of Ch 13 patterns.

## §3.1 From prompts to autonomous workflows

LLMs aren't text-in/text-out boxes. They're the reasoning engine inside a workflow — the loop around the model (retry, call a tool, stop) is what makes it reliable. A small model in a good loop beats a huge model running solo. **Quality is in the workflow, not the model.**

## §3.2 Foundational concepts

### §3.2.1 Five-Step Loop

Every agent runs the same cycle: get a goal, look around, plan, act, learn. Skip "learn" and the agent repeats its mistakes. Flow: `Get Mission ─▶ Scan ─▶ Think ─▶ Act ─▶ Learn ─▶ repeat`.

```ts
while (!done(mission, state)) {
  state.observations.push(await scan(state));
  state.plan = await think(mission, state);
  state.memory.push({ step: state.plan[0], outcome: await act(state.plan[0]!) });
}
```

### §3.2.3 Context Engineering & Digital Common Sense

*Context engineering*: pick what info goes into each prompt — including what to drop. *Digital common sense*: when something breaks, tell the model so it can pick another way; don't crash silently. Flow: `memory / RAG / prior ─▶ context manager ─prune─▶ LLM ─▶ tool ─error fed back─▶ next loop`.

```ts
async function callTool(name: string, args: unknown) {
  try { return { ok: true, value: await tools[name](args) } }
  catch (err) { return { ok: false, error: explain(err) } }   // show, don't hide
}
```

### §3.2.4 Spectrum of Autonomy

| Band | What it looks like | Who's in charge |
| ---- | ------------------ | --------------- |
| **Less** | Fixed steps; LLM just fills text (prompt chains, template RAG). | Humans. |
| **Semi** | Agent picks between a few tools; humans approve risky bits. | Shared. |
| **Highly** | Agent plans its own work over long periods (swarms, long-lived actors). | Mostly the agent — needs budgets and evals. |

`Less ◀── prompt chain ─── single agent + HITL ─── multi-agent swarm ──▶ Highly`

## §3.3 The four foundational patterns

### §3.3.1 Reflection

Model writes a draft, critiques it against a checklist, revises. Stop when the checklist passes or you hit a retry cap. Flavours: **self** (one model, two hats — cheap but biased), **dual-model** (different model as critic), **execution-grounded** (compiler / tests / schema as critic — most reliable; Reflexion, LATS). Out of tries ▶ return best so far. Flow: `Generator ─draft▶ Critic ─score ≥ theta─▶ return (else critique loops back; out of tries ▶ best-of-N)`.

```ts
for (let i = 0; i < ceiling; i++) {
  const draft = await generator({ task, critique, prior: drafts.at(-1)?.text });
  const { score, notes } = await critic(draft, rubric);
  drafts.push({ text: draft, score });
  if (score >= rubric.threshold) return draft;
  critique = notes;
}
return drafts.sort((a, b) => b.score - a.score)[0]!.text;     // best-of-N fallback
```

### §3.3.2 Tool Use & ACI

Give the model real abilities (fetch data, call an API). The *boundary* matters: type-check inputs, return clear errors, make calls safe to retry. Watch out: too many tools (model picks wrong — split across specialists) and made-up arguments (catch at the boundary, send the error back). Ch 12 (MCP) standardises this boundary. Flow: `Agent ─call▶ [validator] ─valid─▶ tool ─▶ env ─result─▶ Agent; invalid ▶ typed error fed back`.

```ts
const parsed = tool.schema.safeParse(args);
if (!parsed.success) return { isError: true, message: parsed.error.message };
try { return { isError: false, value: await tool.run(parsed.data as never) } }
catch (err) { return { isError: true, message: (err as Error).message } }
```

### §3.3.3 Planning

For big tasks: break into steps, run them, watch results, adjust. *Static* drafts the whole plan up front; *dynamic* edits as it goes. *ReAct* alternates think → act → observe per step. *Plan-as-DAG* runs independent branches in parallel. Pitfalls: planning a 1-step question; sticking to a stale plan. Flow: `Planner ─▶ {A, B, C in parallel} ─▶ D ─▶ stitch ─(surprise?)─▶ replan ↻`.

```ts
while (done.size < steps.length) {
  const ready = steps.filter(s => !done.has(s.id) && s.deps.every(d => done.has(d)));
  const results = await Promise.all(ready.map(async s => [s.id, await s.action()] as const));
  for (const [id, obs] of results) {
    done.set(id, obs);
    if (shouldReplan(obs)) return planner.replan(steps, done);
  }
}
```

### §3.3.4 Multi-Agent Collaboration

A small team of specialists, each with its own role and tools. **Vertical (supervisor):** a boss hands work out and stitches answers back — easy to debug and secure. **Horizontal (peer):** agents talk to each other, whoever fits speaks up — good for brainstorming, prone to looping unless a "who speaks next" rule is in place. Shapes: `Supervisor ─▶ W1, W2, W3` (vertical) · `A ◀▶ B ◀▶ C` with speaker-selection (horizontal).

## §3.4 The three emergent patterns

### §3.4.1 Evaluator-Optimizer

Stricter Reflection: *two different agents* (often different model families). Generator drafts; Evaluator scores against an itemised checklist. Loop until score is high enough or budget runs out. Must-haves: itemised rubric, oscillation detection, keep the best draft as fallback. Flow: `task ─▶ Generator ─draft─▶ Evaluator ─score─▶ ≥ theta ? yes ▶ return (else critique loops back; oscillation ▶ best-of-N)`.

### §3.4.2 Dynamic Routing

Not every task needs your most expensive model. Put a cheap, fast classifier at the door; send easy work to small models, hard work to big ones. Catch: if the router is slow, you've made things worse.

| Strategy | How | Best for |
| -------- | --- | -------- |
| **Static** | Fixed map: task type → model. | Predictable pipelines. |
| **Dynamic** | Small model picks at runtime. | Tasks vary a lot. |
| **Hybrid** | Big model plans, cheap ones execute. | Many heterogeneous steps. |

`task ─▶ Router ─{trivial→small, standard→mid, hard→frontier} ─▶ telemetry ─▶ refit (Ch 14)`

### §3.4.3 Handoff / Swarm

Multi-Agent with no boss. One specialist holds the chat; when the topic changes, it hands off (with state) to another. Great for `sales → tech → billing`. Pitfalls: tone shifts (announce the handoff), losing context (pass state), ping-pong (a "don't bounce" rule). Ch 11 (A2A) standardises cross-system handoff. Flow: `user ─▶ Sales ─handoff─▶ Tech ─handoff─▶ Billing` with a loop detector that blocks ping-pong.

## §3.5 Human-agent alignment

### §3.5.1 Tripartite Framework

Three questions every agent should answer. **Outcome**: *what's this for?* — declared purpose. **Causal**: *how is it doing it?* — visible reasoning, tool calls, retries (Ch 8 Kanban, Ch 14 traces). **Interactional**: *how do I steer it?* — pause, inject, approve, reject (Ch 15 HITL).

### §3.5.2 Patient Delegation

Agent jobs can take minutes or hours. Users have to swap two habits: expecting instant answers, and driving every step. The user becomes a manager — hand off the goal, watch progress, jump in if needed. Don't shove a 10-minute task through a synchronous request/response endpoint.

`user ─delegate─▶ task store ─▶ async runtime ─▶ progress (watch / intervene); ◀ handle / artefact`

## §3.6 Evaluation-Driven Development

Your eval suite caps your quality, so build it first and grow it alongside the agent. Two axes: **objective** (code-checkable) vs **subjective** (LLM-judged), and **per-example** (each test has its own right answer) vs **universal** (one rule for all outputs). Best habit: eval each step on its own, not just the whole thing — failures localise.

| Type | Ground truth | Example | How to check |
| ---- | ------------ | ------- | ------------ |
| Objective / code | Per-example | Pull the date from this invoice. | Exact match against labels. |
| Objective / code | Universal | Captions under 10 words. | Code counts words. |
| LLM-as-judge | Per-example | Does the essay cover topics A, B, C? | Another model checks each topic. |
| LLM-as-judge | Universal | Is the tone professional? | Another model scores against a rubric. |

## Patterns from Chapter 13 (§13.11)

Other named patterns from Ch 13.

- **§13.11.1 Plan-and-Execute** — opposite of ReAct. Planner emits the whole plan; executors run it without re-planning. Auditable, rigid.
- **§13.11.2 ReWOO** — planner emits all tool calls with placeholders → a worker batches them → a solver writes the final answer. **Only two LLM calls** regardless of how many tools.
- **§13.11.3 Tree-of-Thoughts / Graph-of-Thoughts** — chain-of-thought as search. ToT branches reasoning, scores branches with a value LLM, prunes the weak ones. GoT adds edges so branches can merge or revisit earlier thoughts.
- **§13.11.4 Multi-Agent Debate** — two+ agents argue different positions; a moderator (or a vote) judges. Cuts hallucinations on contested facts. Pair models from *different families*.
- **§13.11.5 LLM-as-Judge / Generator-Critic** — separate LLM scores another's output against a rubric. Generator-Critic closes the loop: critic rejects → generator retries. Standard in eval pipelines (Promptfoo, Braintrust, Patronus AI).
- **§13.11.6 Voyager-Style Skill Acquisition** — distil successful solutions into named, callable *skills*; store in a vector-indexed library. The library compounds over time.
- **§13.11.7 Agentic RAG: Self-RAG / CRAG / Adaptive-RAG** — RAG plus decision logic. Self-RAG: per-chunk retrieve-or-not tokens. CRAG: confidence classifier + web-search fallback. Adaptive-RAG: route by difficulty (direct ▶ one-shot RAG ▶ multi-step).
- **§13.11.8 Anthropic Computer Use Loop** — GUI agent perception-action: `screenshot ─▶ model picks typed action ─▶ executor runs it ─▶ new screenshot ─▶ loop`. Failures self-recover.

### §13.11.9 Other patterns

| Pattern | One-liner |
| ------- | --------- |
| **Function-Calling Fan-Out** | Model emits several independent tool calls in one turn; runtime runs them in parallel. |
| **Reflexion + Episodic Replay** | Reflection + persistent storage so the next session starts knowing last session's failures. |
| **Speculative Execution** | Run cheap + expensive trajectories in parallel; cancel the expensive one if cheap converges first. |
| **Agent-as-a-Skill** | Expose a whole agent as a callable tool via MCP / A2A — compose agents hierarchically. |
| **Prompt Compression** | A small model summarises the working context so the big model only consumes the distilled version. |
| **Constitutional Agents** | Agent prompt includes a "constitution" + self-critique bound to it. Cheap complement to a Conscience Layer. |
| **Skill Stitching** | Voyager skills indexed by description, chained through a Plan-and-Execute planner — long-horizon workflows. |
| **Agentic Retrieval Mesh** | Specialist agents per retrieval surface (vector / graph / web / DB); coordinator picks per sub-query. |

## Summary cheat-sheets (§3.2.2 + §3.7)

### Six Universal Laws

| Law | Says | Do |
| --- | ---- | -- |
| **Iterative Refinement** | Quality goes up with extra passes. | Plan for several passes; the loop is the unit of work. |
| **Evaluation Dominance** | Evals cap your quality more than your prompt. | Take evals seriously from day one (Ch 14). |
| **Tool Curation** | Past ~30 tools the model picks wrong. | Split tools across specialists (Ch 10). |
| **Specialization** | A team of small experts beats one big know-it-all. | Build teams, not bigger models (Chs 8–10). |
| **Patient Delegation** | Higher quality costs time. | Design async, observable surfaces. |
| **Token Velocity** | One task secretly fires dozens of calls. | Cheap models in-between; expensive only for hard steps. |

### Pattern picker

| If your problem … | reach for … | § |
| ----------------- | ----------- | - |
| Clear scoring rule; one-shot is *almost* right. | [Reflection](#331-reflection) — cap the retries. | 3.3.1 |
| Needs real-time or company-specific data. | [Tool Use](#332-tool-use--aci) with strict schemas. | 3.3.2 |
| Steps depend on each other. | [Planning](#333-planning) — graph if independent. | 3.3.3 |
| Several skills no single prompt covers. | [Multi-Agent](#334-multi-agent-collaboration) — start vertical. | 3.3.4 |
| Quality > cost; output is scorable. | [Evaluator-Optimizer](#341-evaluator-optimizer) with a separate critic. | 3.4.1 |
| Cost matters; difficulty varies. | [Dynamic Routing](#342-dynamic-routing) — router must be faster than it saves. | 3.4.2 |
| Users naturally cross domains in a chat. | [Handoff / Swarm](#343-handoff--swarm) — announce + no ping-pong. | 3.4.3 |
| Not sure. | **Start small**: one agent + [Tool Use](#332-tool-use--aci); add others only when evals demand it. | 3.7 |

**Every extra pattern costs tokens, latency, complexity, new failure modes. Start small; add structure only when evals show simpler isn't enough.**

## See also — runnable cross-reference

This chapter is theory-only, but a runnable composition of *Planning (§3.3.3 plan-as-DAG)*, *Multi-Agent Collaboration (§3.3.4)*, *Tool Use (§3.3.2)*, and *Patient Delegation (§3.5.2)* lives here: [`../ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/`](../ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/). It uses LangGraph.js with an append-reducer to fan out per-image analysis, fan in for per-series synthesis, then synthesise temporal evolution — a clean small-scale precursor to the actor-mesh fan-out/fan-in built in Ch 9.
