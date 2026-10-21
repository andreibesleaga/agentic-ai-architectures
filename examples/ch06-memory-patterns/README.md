# Chapter 6 — Perception and Cognitive Memory Patterns

Notes for Chapter 6 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

Chapter 6 is mostly theory with one runnable example at the end. This README is a short pointer; the runnable §6.7 example is in [`experience-buffer/`](./experience-buffer/). Open the manuscript for the deep version of each pattern.


---

## §6.1 — Perception: the cognitive gateway

Most things people blame on "bad memory" are really a *perception* problem. Agents see far more than any context window can hold. The fix is an **Agent Cognitive Compressor**: a controller that decides, each turn, which slice of the world is allowed to update internal state. **Bigger windows aren't the answer; selective retrieval against a well-organised store is.**

## §6.2 — Foundations

- **Write-Manage-Read loop** — unlike classic RAG (immutable DB), the agent itself edits, prunes, summarises, and conflict-resolves the store it later reads from. That management step is what separates a real cognitive architecture from a scratchpad.
- **Memory = belief state (POMDP)** — the agent can't see the world perfectly, so it keeps a probabilistic summary of its history and acts to update it. **Memory is that belief state, made concrete.** Empirically, memory architecture moves reliability more than swapping the LLM.
- **Forgetting** — naive stores grow forever. Two classical mechanisms migrated into agent design: **spreading activation** (one node lights up related nodes) and the **Ebbinghaus curve** (probabilistic decay unless accessed or marked critical). Mnemosyne is the canonical 2025 architecture built around the curve.

## §6.3 — CoALA taxonomy

Mapping cognitive-science memory types onto language agents (Sumers, Yao, Narasimhan, Griffiths 2023). Confuse them and you get **context rot** — the agent re-reads its own irrelevant past until cost balloons.

| Type | Implementation | What it stores |
| ---- | -------------- | -------------- |
| **Working** | Context window; rolling N-turn buffer | The current execution step |
| **Episodic** | Time-stamped state-action-reward logs | *What happened, in what order, with what outcome* |
| **Semantic** | Vector DB · knowledge graph · symbolic store | *What the agent knows to be true*, distilled from episodes |
| **Procedural** | Executable code · skill files · stored functions | *How to do a recurring task*, deterministically |

**Episodic → Semantic consolidation** is what prevents the agent from re-discovering the same constraint via repeated failure. **Procedural memory** (Voyager-style — Wang et al. 2023) eliminates the cost of regenerating a known-working solution.

## §6.4 — The Experience Buffer

A staging area between perception and long-term memory; in agentic systems it also holds *verbalized self-reflections* before they harden into semantic guardrails. **Prioritized Experience Replay** biases sampling toward high-signal events (failures, surprises). The standard implementation is a **SumTree** — O(log N) priority-weighted sampling. Pair this with **Reflexion-style reflection** (Shinn et al. 2023): write a first-person critique on failure, append to the buffer, and let the next attempt steer away. Frontier: **ReasoningBank** (Google 2025) distils every trajectory, success or failure, into a callable strategy.

## §6.5 — Contemporary memory architectures (2025–2026)

| System | Innovation |
| ------ | ---------- |
| **AgeMem** (Yu et al. 2026, arXiv:2601.01885) | Memory ops as RL-learned actions (store / retrieve / update / summarise / discard) |
| **MEM1** (Zhou et al. 2025, arXiv:2506.15841) | Constant-size internal state; end-to-end RL consolidation |
| **ABBEL** (Lidayan et al. 2025, arXiv:2512.20111) | Belief state expressed in natural language; agent acts on the posterior alone |
| **ReasoningBank** (Ouyang et al. 2025, arXiv:2509.25140) | Failure mining → preventative guardrails + Memory-Aware Test-Time Scaling |
| **G-Memory** (Zhang et al. NeurIPS 2025, arXiv:2506.07398) | 3-tier hierarchical graph for multi-agent systems |
| **HiMem** (Zhang, Yang, Tan, et al. 2026, arXiv:2601.06377) | Topic-aware event-surprise dual-channel segmentation |
| **Mnemosyne** (Jonelagadda et al. 2025, arXiv:2510.08601) | Probabilistic temporal decay + core summary; edge-compatible |
| **MemPalace** (lhl 2025) | Method-of-Loci spatial hierarchy; deterministic write path |
| **Karpathy LLM Wiki** | Pre-compiled Markdown KB; immutable Raw Sources layer + `CLAUDE.md`/`AGENTS.md` schema |
| **Amazon Bedrock AgentCore Memory** | GA 2026; episodic store + cross-episodic reflection |
| **GABBE** (Besleaga 2026) | 4-layer memory + 10-Gate enforcement for coding agents |

**Enterprise managed-memory** (§6.5.10) — pick a platform rather than rebuilding the substrate: **Mem0** (vector + graph + key-value composite; SOC 2), **Zep + Graphiti** (temporal knowledge graph with `valid_at`/`invalid_at`; SOC 2 Type II + HIPAA BAA), **LangMem** (LangChain-native), **Microsoft Agent Framework** (Azure-native), with **Qdrant** / **Pinecone** as vector substrates.

**Memory poisoning** (§6.5.12) is the new attack surface: an adversary plants instructions the agent stores; the poison alters behaviour on every future retrieval and persists across sessions. Mitigations: **audit logging** (hash-chained), **RBAC at retrieval time** (not just at write time), **shadow-agent discovery**, **multi-tenancy + dual-gate access**. These threats are why the Conscience Layer below is *structural*, not prompt-engineered.

## §6.6 — The Conscience Layer

Long sessions suffer **instruction drift**: foundational ethical and operational constraints fade as the context fills. Working / episodic / semantic memory can't fix this — the agent won't retrieve a rule it has forgotten to look for. The Conscience Layer operates **outside the read-write loop**, tracks soft preferences + ethical boundaries + strict constraints, and **re-injects** them at controlled intervals. Borrowed from UNIX: bifurcate the architecture into a **Core Principle Layer** (read-only, isolated overseer) and an **Application Layer** (adaptive learning + tool use). Advanced instantiations attach **cryptographic authorization**.

---

## Runnable: experience-buffer

📦 **[`experience-buffer/`](./experience-buffer/)** — Bun example: SumTree + Zod-validated records + JSON persistence, ~150 lines TS, one runtime dep (Zod). **5/5 tests pass** covering all §6.7 acceptance criteria (a)–(d).

```bash
cd experience-buffer
bun install
bun run dev    # 10 experiences in; failures (priority 1.0) replayed ~5× more than successes (priority 0.2)
bun run test   # strict typecheck + (a)–(d) acceptance criteria
```

Ch 7's `validation-reasoning-loop` vendors a byte-identical copy of this buffer (`src/buffer.ts`) so rejected plans + reflections land in the same buffer while the example stays self-contained.

**Bottom line.** A 2026 agent isn't powerful because its context window is bigger. It's powerful because it has a tagged, managed, prioritized, decaying, auditable memory substrate underneath it, plus a Conscience Layer that re-injects the rules the rolling buffer forgets.

## Sources

- Sumers, Yao, Narasimhan, Griffiths, *Cognitive Architectures for Language Agents (CoALA)*, 2023. [arXiv:2309.02427](https://arxiv.org/abs/2309.02427)
- Shinn et al., *Reflexion*, NeurIPS 2023. [arXiv:2303.11366](https://arxiv.org/abs/2303.11366)
- Wang et al., *Voyager*, 2023. [arXiv:2305.16291](https://arxiv.org/abs/2305.16291)
- Zhou et al., *LATS*, 2024. [arXiv:2310.04406](https://arxiv.org/abs/2310.04406)
- Ouyang et al., *ReasoningBank*, 2025. [arXiv:2509.25140](https://arxiv.org/abs/2509.25140)
- Mem0 <https://mem0.ai> · Zep + Graphiti <https://getzep.com> · Bedrock AgentCore Memory <https://aws.amazon.com/bedrock/agentcore/>
- GABBE (Besleaga 2026). <https://github.com/andreibesleaga/GABBE>
