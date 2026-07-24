# Chapter 3 — Agentic Design Patterns

Companion examples for Chapter 3 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

The chapter's core idea: **quality is in the workflow, not the model.** LLMs are the reasoning engine inside a loop — the loop around the model (retry, call a tool, critique, stop) is what makes it reliable. This directory ships a runnable sampler of the chapter's core patterns; the full theory (all 14 patterns, the Six Universal Laws, the Chapter 13 bonus catalog) lives in the book chapter itself.

## Runnable: [`patterns-sampler/`](patterns-sampler/)

Eight minimal, self-contained TypeScript demos — one per core pattern. Zero framework: the raw `openai` SDK against OpenRouter plus a ~120-line LLM seam, so the loop being taught stays fully visible. Every demo runs **offline by default** (deterministic scripted mock, no API key needed) and switches to live OpenRouter calls when `OPENROUTER_API_KEY` is set.

```bash
cd patterns-sampler/
bun install
bun run dev            # all 8 demos, step-by-step traces
bun run src/index.ts 6 # just one (e.g. Evaluator-Optimizer)
bun test               # offline, deterministic, no key needed
```

| # | Pattern | § | Demo | Scenario |
| - | ------- | - | ---- | -------- |
| 1 | Five-Step Loop | 3.2.1 | [`01-five-step-loop.ts`](patterns-sampler/src/patterns/01-five-step-loop.ts) | Robot vacuum: scan → think → act → learn until the corridor is clean |
| 2 | Reflection | 3.3.1 | [`02-reflection.ts`](patterns-sampler/src/patterns/02-reflection.ts) | Draft → critic scores against a rubric → revise; best-of-N fallback |
| 3 | Tool Use & ACI | 3.3.2 | [`03-tool-use.ts`](patterns-sampler/src/patterns/03-tool-use.ts) | Schema-validated tools; an invalid call's typed error is fed back |
| 4 | Planning (plan-as-DAG) | 3.3.3 | [`04-planning-dag.ts`](patterns-sampler/src/patterns/04-planning-dag.ts) | Trip brief: parallel independent steps, one surprise-triggered replan |
| 5 | Multi-Agent (vertical) | 3.3.4 | [`05-supervisor-team.ts`](patterns-sampler/src/patterns/05-supervisor-team.ts) | Supervisor delegates researcher → writer → editor, stitches the answer |
| 6 | Evaluator-Optimizer | 3.4.1 | [`06-evaluator-optimizer.ts`](patterns-sampler/src/patterns/06-evaluator-optimizer.ts) | Separate generator/evaluator models, itemised rubric, oscillation stop |
| 7 | Dynamic Routing | 3.4.2 | [`07-dynamic-routing.ts`](patterns-sampler/src/patterns/07-dynamic-routing.ts) | Cheap classifier routes trivial/standard/hard tasks to model tiers |
| 8 | Handoff / Swarm | 3.4.3 | [`08-handoff-swarm.ts`](patterns-sampler/src/patterns/08-handoff-swarm.ts) | Sales → tech → billing handoffs with state and a ping-pong guard |

Real-world use cases per pattern (incident-remediation bots, code-gen critiqued by tests, cost-tiered chatbots, omni-domain support desks, …) are outlined in the [sampler README](patterns-sampler/README.md).

## Theory in brief

The chapter covers more than the sampler demos. One-line map — read the chapter for the substance:

| § | Concept | One-liner |
| - | ------- | --------- |
| 3.2.2 | Six Universal Laws | Iterative refinement, evaluation dominance, tool curation (dozens, not hundreds), specialization, patient delegation, token velocity |
| 3.2.3 | Context Engineering | Pick what goes into each prompt — including what to drop; feed errors back, never crash silently |
| 3.2.4 | Spectrum of Autonomy | Prompt chain → single agent + HITL → swarm; more autonomy needs budgets + evals |
| 3.5.1 | Tripartite Framework | Every agent answers: what's this for, how is it doing it, how do I steer it |
| 3.5.2 | Patient Delegation | Agent jobs take minutes/hours — design async, observable surfaces, not request/response |
| 3.6 | Evaluation-Driven Development | Your eval suite caps your quality; build it first (objective vs LLM-judged × per-example vs universal) |
| 13.11 | Bonus catalog | Plan-and-Execute, ReWOO, ToT/GoT, Debate, LLM-as-Judge, Voyager skills, Agentic RAG, Computer Use, … (Ch 13) |

### Pattern picker

| If your problem … | reach for … | demo |
| ----------------- | ----------- | ---- |
| Clear scoring rule; one-shot is *almost* right | Reflection (cap the retries) | 02 |
| Needs real-time or company-specific data | Tool Use with strict schemas | 03 |
| Steps depend on each other | Planning — graph if independent | 04 |
| Several skills no single prompt covers | Multi-Agent — start vertical | 05 |
| Quality > cost; output is scorable | Evaluator-Optimizer, separate critic | 06 |
| Cost matters; difficulty varies | Dynamic Routing (router must be faster than it saves) | 07 |
| Users naturally cross domains in a chat | Handoff / Swarm — announce + no ping-pong | 08 |
| Not sure | Start small: one agent + Tool Use; add structure only when evals demand it | 03 |

**Every extra pattern costs tokens, latency, complexity, new failure modes. Start small.**

## See also

- [`../ch10-team-archetypes/archetype-arena/`](../ch10-team-archetypes/archetype-arena/) — the four multi-agent topologies compared on one workload.
- [`../ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/`](../ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/) — a production-shaped composition of Planning + Multi-Agent + Tool Use + Patient Delegation (LangGraph.js fan-out/fan-in).
- Chapter 12 (MCP) standardises the Tool Use boundary; Chapter 11 (A2A) standardises cross-org Handoff; Chapter 14 operationalises Evaluation-Driven Development.
