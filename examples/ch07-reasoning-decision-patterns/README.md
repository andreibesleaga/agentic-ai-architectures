# Chapter 7 — Reasoning and Decision Patterns

Notes for Chapter 7 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

Chapter 7 wraps a System 1 generative model in a System 2 deliberative layer — reasoning loops, validators, reflective critics, symbolic gates. This README is a short pointer; the runnable §7.11 example is in [`validation-reasoning-loop/`](./validation-reasoning-loop/). Open the manuscript for the deep version of each pattern.

---

## §7.1–§7.2 — Why a model needs a wrapper

Kahneman's split: **System 1** is fast, pattern-matching; **System 2** is slow, deliberate. A plain LLM is a System 1 engine. Scale doesn't fix this: more parameters and longer context produce a more eloquent System 1, but they don't add the ability to backtrack, verify, or refuse. Three failure modes follow — *linear error propagation*, *overconfident reasoning*, *scaling-hypothesis ceiling*. The fix is to wrap System 1 in a separate System 2 layer: reasoning loops, validators, reflective critics, symbolic gates.

## §7.3 — Adding deliberation

- **Test-time compute** — buy deliberation at inference time, not in pre-training. The architect chooses how much to spend per turn.
- **Project Aletheia** (Dixit, Liang, Telang, et al. 2026, arXiv:2601.14290) — distil the *process of error repair* into a small model via verifier-guided fine-tuning on traces that include explicit self-corrections. Makes System 2 tractable on the edge.

## §7.4 — The Reflection family

Generate → critique → refine → repeat, until quality is good enough or budget runs out. Variants: **self-critique** (cheap, biased), **dual-model** (independent critic), **execution-grounded** (compiler / tests as critic — most reliable). **Reflexion** (Shinn et al. 2023) extends reflection *across* sessions via verbal RL. **LATS** (Zhou et al. 2024) wraps reflection in MCTS. **PRMs** score every intermediate step. Always cap iterations + tokens.

## §7.5 — OODA loop + security asymmetry

Observe → Orient → Decide → Act. **Orient is the natural place to insert System 2 deliberation.** Catch: because the agent *must* observe untrusted, web-scale input, the sensory channel **is** the attack surface. Every phase has a corresponding attack (prompt injection, context manipulation, reward hacking, action hijacking). Mitigation: deterministic outcome anchoring, HITL at high-impact junctures, symbolic gates between Decide and Act (§7.6).

## §7.6 — Neuro-symbolic governance: R-CCAM

The **Structured Cognitive Loop / SCL** (Kim 2025, arXiv:2511.17673) splits cognition into five phases: **R**etrieval → **C**ognition (neural proposer) → **C**ontrol (symbolic gate) → **A**ction → **M**emory. The Control phase intercepts every proposal and *programmatically* checks evidence citations, redundancy, and policy invariants before any tool can fire. SCL reports **zero policy violations** on multi-step conditional reasoning — strong evidence that architectural separation beats prompt-engineered compliance. This pattern is what the §7.11 runnable implements.

## §7.7 — Neurocognitive constraints · SLOW

Engineered limits that prevent **context rot** (the agent re-reading its own irrelevant past). Three classical constraints: memory stratification (Ch 6), attentional bottlenecks, episodic-buffer binding. **SLOW** (Wei, Li, Jiang 2026, arXiv:2603.28062) is the canonical implementation — structurally separates *learner-state inference* from *instructional action selection*. General lesson: a structural separation of inference modules outperforms an entangled single pass, even on the same model.

## §7.8 — The Validation Reasoning Loop

The chapter's central artefact and the §7.11 runnable. Six steps: (1) state init + mutual exclusion, (2) System 1 proposal, (3) System 2 constraint validation, (4) meta-cognitive scoring, (5) async execution with per-step error capture, (6) reflection persisted into the Ch 6 Experience Buffer. **Why it pays off:** kills the *silent failure* — silent failures become typed deterministic rejections the agent must address before it's allowed to proceed.

## §7.9 — GABBE RARV + 10-Gate Quality System

GABBE (Besleaga 2026) is §7.6 applied to AI software engineering. **RARV** = Reason → Act (via MCP) → Reflect → Verify (linters + types + TDD). The **10-Gate Quality System** sequences every feature through S01 Requirements → S02 Design → S03 Specification → S04 Tasks → S05 Implementation → S06 Testing → S07 Security → S08 Code Review → S09 Staging → S10 Production with HITL at critical junctions.

## §7.10 — REMem (reasoning + episodic memory)

A reasoning loop that can't consult its own past is doomed to repeat it. **REMem** (Shu et al. 2026, arXiv:2602.13530, ICLR 2026 poster) adds *mental time travel* — an agentic retriever that traverses a temporal memory graph to surface causally relevant past episodes, not just lexically similar ones. **Architectural implication:** §7.8 steps 3 and 4 should consult the Ch 6 Experience Buffer; that's exactly what the §7.11 runnable does.

---

## Runnable: validation-reasoning-loop

📦 **[`validation-reasoning-loop/`](./validation-reasoning-loop/)** — Bun example that vendors a byte-identical copy of the Ch 6 experience buffer into `src/buffer.ts` (deliberate copy, not a workspace dep). Composes the Ch 4 Loop + Ch 4 Evaluator-Optimizer + Ch 6 Experience Buffer into the §7.8 flow. OpenRouter proposer with deterministic scripted fallback; **6/6 tests pass** covering all §7.11 acceptance criteria.

```bash
cd validation-reasoning-loop
bun install
bun run dev    # 3 iterations: invalid → low-score → valid plan
bun run test   # strict typecheck + (a)–(d) acceptance criteria
```

**Bottom line.** Reliability is a property of the architecture wrapping the model, not the model itself: a System 1 proposer, a System 2 validator and scorer, a deterministic execution boundary, and a reflective buffer that carries the lessons forward.

## Sources

- Shinn et al., *Reflexion: Language Agents with Verbal RL*, NeurIPS 2023. [arXiv:2303.11366](https://arxiv.org/abs/2303.11366)
- Zhou et al., *Language Agent Tree Search (LATS)*, 2024. [arXiv:2310.04406](https://arxiv.org/abs/2310.04406)
- Kim, *Structured Cognitive Loop / R-CCAM*, 2025. [arXiv:2511.17673](https://arxiv.org/abs/2511.17673)
- Dixit, Liang, Telang, et al., *Project Aletheia*, 2026. [arXiv:2601.14290](https://arxiv.org/abs/2601.14290)
- Wei, Li, Jiang, *SLOW Framework*, 2026. [arXiv:2603.28062](https://arxiv.org/abs/2603.28062)
- Shu et al., *REMem*, ICLR 2026. [arXiv:2602.13530](https://arxiv.org/abs/2602.13530)
- Besleaga, *GABBE*, 2026. <https://github.com/andreibesleaga/GABBE>
- Ouyang et al., *ReasoningBank* (Google Research), 2025. [arXiv:2509.25140](https://arxiv.org/abs/2509.25140)
