# Experience Buffer — Minimal Prioritized Replay (Bun)

Ch 6 §6.7 hands-on. A tiny prioritized **Experience Buffer**: a **SumTree** for O(log N) priority-weighted sampling, Zod-validated records, and a JSON file so the reflections survive a process restart. ~150 lines of TypeScript and one runtime dep (Zod).

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **experience-buffer**.

![Screenshot](./docs/screenshot.png)

---

## Run

```bash
bun install

bun run dev      # 10 experiences in, 1000-trial sampling out; shows failures (priority 1.0) replayed ~5× more often than successes (priority 0.2)

bun run test     # strict typecheck + acceptance suite (a)–(d)
```

Expected demo output:

```
Stored 10 experiences.

Sampling 3 records × 1000 trials. Selection counts (top 5 by frequency):
  failure  priority=1.00  selected=469× (step 1: rejected, retry next time)
  failure  priority=1.00  selected=468× (step 7: rejected, retry next time)
  ...
```

## What it teaches

The five §6.7 primitives the snippet exposes — all in `src/buffer.ts`:

| Primitive | Where to find it |
| --------- | ---------------- |
| **Zod-validated record** | `ExperienceSchema` |
| **SumTree for O(log N) sampling** | `class SumTree` → `sample()` |
| **Prioritized replay** | `ExperienceBuffer.sample(k)` |
| **Reflection persistence** | `ExperienceBuffer.add()` → `persist()` |
| **Top-k eviction** | `lowestPriorityIndex()` |

## Acceptance criteria (Table 6-4)

| # | Criterion | How it's verified |
| - | --------- | ----------------- |
| (a) | `sample` in O(log N); `add` / `updatePriority` are O(N) bounded by capacity (they `findIndex` a slot) | `(a)` test: 1024 adds (untimed; each persists to disk), then 8192 timed samples complete in under 2 s |
| (b) | High-priority surfaced more than uniform | `(b)` test: priority-1.0 entries selected ~10× more than priority-0.1 |
| (c) | Reflections persist across restarts | `(c)` test: write, then new ExperienceBuffer reloads the same reflection |
| (d) | Eviction preserves top-k | `(d)` test: lowest-priority entry is always the one evicted |

## How Ch 7 uses this

The Ch 7 `validation-reasoning-loop` example vendors a byte-identical copy of this buffer into its own `src/buffer.ts` (deliberate copy, not a workspace dependency, so each example stays self-contained). When the loop's validator rejects a plan or a tool throws, the failure is written here with a verbalized reflection so the next reasoning pass can learn from it.

## Differences from the book's snippet (§6.7.4)

- `SumTree.sample` returns `-1` when the tree is empty, exactly as in the book's listing; `ExperienceBuffer.sample()` checks for that sentinel before indexing `items`.
- Strict TypeScript means we use non-null assertions (`nodes[idx]!`) and explicit type guards in `list()` — purely structural, no behaviour change.
