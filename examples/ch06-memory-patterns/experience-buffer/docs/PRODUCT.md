# Experience Buffer — Product Design

> Companion document for **Chapter 6 §6.7** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*. Synthesised from the chapter manuscript and the code under `src/`. Render the diagrams via `bash scripts/render-product-diagrams.sh` (repo root) before reading.

## 1. Summary

A single file-backed TypeScript module that lets an agent **learn from its own past** by writing reflection-augmented experience records into a prioritized buffer and replaying high-priority entries on subsequent turns. The buffer combines a Zod-validated record type, a SumTree for O(log N) priority-weighted sampling, and a JSON file as the durability surface. It materialises §6.4 Prioritized Experience Replay + §6.4.2 Reflection-Augmented Buffer + §4.6 State Checkpointing at buffer granularity, in roughly 130 lines of code.

## 2. PRD — Product Requirements

- **Audience.** A single autonomous loop (e.g. the Chapter 4 §4.8 ReAct loop) running locally on Bun or Node ≥22; one user goal at a time.
- **Problem.** Uniform replay under-samples critical events; naive priority queues stall a high-frequency action loop; failures are usually discarded rather than mined.
- **Goals.** (a) record every action with state/reward/reflection; (b) sample with priority bias in O(log N); (c) survive process restarts; (d) bounded memory via lowest-priority eviction.
- **Non-goals.** Distributed storage; multi-agent coordination; vector search (deferred to Ch9 and Ch5 respectively).
- **Acceptance criteria (Table 6-4 in the manuscript).** (a) `add` / `sample` / `updatePriority` each O(log N); (b) high-reward and high-error events sampled more often than uniform; (c) reflections persist across restarts; (d) at-capacity eviction preserves the top-_k_ priority entries.

## 3. SPEC — Functional & Non-Functional

**Functional**

- `add(e: Experience)`: Zod-validate, write to a free or evicted slot, update the SumTree, persist.
- `sample(k: number)`: return up to k priority-weighted experiences using SumTree segment sampling.
- `updatePriority(id, priority)`: re-weight a stored experience (e.g. after a TD-error update).
- `size()` / `list()` / `load()` / `persist()`: convenience + the persist/load contract.
- `Experience` schema: `id, state, action, reward, outcome, reflection?, priority, ts`.

**Non-functional**

- Strict TypeScript (`tsconfig.json#strict: true`); zero `any` in the buffer module.
- Persistence is synchronous `writeFileSync` after every mutation — simple and durable, not high-throughput.
- Single-writer model; no locking. Concurrent processes corrupt the buffer.
- Empty-tree sampling returns `[]` (no exceptions).

**Out-of-scope**

- Concurrent writers, vector search, networked replication.

## 4. User Stories

1. *As an agent loop, I want to write a `failure` event with a verbalized reflection so that the next planning step can retrieve it before re-trying.*
   - Given an `Experience` with `outcome: "failure"` and a `reflection` string, when `add()` is called, the entry is persisted to `buffer.json` with priority unchanged.
   - When `sample(k)` runs in a fresh process, the failure entry is reachable.

2. *As an agent loop, I want priority-weighted sampling so that high-error events are surfaced more often than uniform.*
   - Given 10 entries — 7 with priority 0.2, 3 with priority 1.0 — when `sample(3) × 1000` runs, the priority-1.0 entries are selected ~5× more often than the 0.2 ones (matches the ratio of priorities).

3. *As an agent loop, I want capacity-bounded storage so that a long-running session doesn't grow memory without bound.*
   - Given a buffer at capacity, when `add()` is called, the lowest-priority entry is evicted; the top-_k_ entries by priority are preserved.

4. *As an agent loop, I want to resume after a crash so that I keep the priority structure I've earned.*
   - Given a populated `buffer.json` on disk, when a new `ExperienceBuffer` is constructed with the same path, the SumTree is rebuilt and `size()` matches the on-disk record count.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — one write + one sample cycle.**

![Runtime](runtime.png)

**Components.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§)  | Implementation in this repo |
|------------------------|------------------------------|
| Episodic memory (§6.3.1) | `ExperienceSchema` + JSON file of typed entries |
| Prioritized Experience Replay (§6.4.1) | `SumTree` in `src/buffer.ts` |
| Reflection-Augmented Buffer (§6.4.2) | Optional `reflection?: string` field on `Experience` |
| State Checkpointing (§4.6) | `persist()` after every mutation; `load()` on construction |
| Acceptance test (a) O(log N) | `src/buffer.test.ts` — 1024 adds + 8192 samples assertion |
| Acceptance test (b) priority weighting | `src/buffer.test.ts` — ~10× ratio assertion |
| Acceptance test (c) restart persistence | `src/buffer.test.ts` — reflection round-trip across new process |
| Acceptance test (d) top-_k_ retention | `src/buffer.test.ts` — eviction assertion |

## 7. Summary

The Experience Buffer is the simplest module in the book that demonstrates four memory primitives at once: episodic capture, prioritized replay, reflection augmentation, and durable persistence. It deliberately omits vector search (Ch5), multi-agent distribution (Ch9), and full Reflexion-style learning loops (Ch7) — those layers compose on top of this contract. The §4.6 Checkpointer interface reappears here at buffer granularity, and Ch7's validation-reasoning-loop consumes the buffer to persist failure reflections back into the cycle.

## 8. References

- Manuscript: Ch6 §6.4 (Prioritized Experience Replay), §6.4.2 (Reflection-Augmented Buffer), §6.7 (hands-on), Table 6-4 (PRD), Figure 6-3 (module diagram).
- Code: `src/buffer.ts` (130 lines), `src/buffer.test.ts` (5 acceptance tests), `src/index.ts` (CLI demo).
- Cross-chapter: Ch4 §4.6 (Checkpointer), Ch7 §7.11 (consumer), Ch14 (observability of the buffer).
