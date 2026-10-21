// Ch6 §6.7 — Simplified Experience Buffer (SumTree + JSON persistence + Zod-validated records).
// Implements the §6.7 manuscript snippet verbatim, including the empty-buffer guard in
// SumTree.sample (`if (this.total() === 0) return -1;`) that the listing already specifies.

import { z } from "zod";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

// 1. Schema for a single experience record.
export const ExperienceSchema = z.object({
  id: z.string(),
  state: z.record(z.string(), z.unknown()),
  action: z.string(),
  reward: z.number(),
  outcome: z.enum(["success", "failure"]),
  reflection: z.string().optional(),
  priority: z.number().min(0),
  ts: z.number(),
});
export type Experience = z.infer<typeof ExperienceSchema>;

// 2. Minimal SumTree for O(log N) priority-weighted sampling.
//    Total nodes = 2*capacity - 1; leaves are nodes[capacity-1 ... 2*capacity-2].
export class SumTree {
  private nodes: number[];
  constructor(public capacity: number) {
    this.nodes = new Array(2 * capacity - 1).fill(0);
  }
  update(leaf: number, value: number): void {
    let idx = leaf + this.capacity - 1;
    const delta = value - this.nodes[idx]!;
    this.nodes[idx] = value;
    while (idx > 0) {
      idx = (idx - 1) >> 1;
      this.nodes[idx]! += delta;
    }
  }
  total(): number {
    return this.nodes[0]!;
  }
  sample(target: number): number {
    if (this.total() === 0) return -1;
    let idx = 0;
    while (idx < this.capacity - 1) {
      const left = 2 * idx + 1;
      const right = left + 1;
      if (target <= this.nodes[left]!) {
        idx = left;
      } else {
        target -= this.nodes[left]!;
        idx = right;
      }
    }
    return idx - (this.capacity - 1);
  }
}

// 3. The buffer: persistence + prioritized replay + reflection-augmented entries.
export class ExperienceBuffer {
  private items: (Experience | null)[];
  private tree: SumTree;
  constructor(public capacity: number, private path = "buffer.json") {
    this.items = new Array(capacity).fill(null);
    this.tree = new SumTree(capacity);
    this.load();
  }

  add(e: Experience): void {
    const parsed = ExperienceSchema.parse(e);
    const free = this.items.findIndex((x) => x === null);
    const slot = free >= 0 ? free : this.lowestPriorityIndex();
    this.items[slot] = parsed;
    this.tree.update(slot, parsed.priority);
    this.persist();
  }

  sample(k: number): Experience[] {
    const out: Experience[] = [];
    const total = this.tree.total();
    if (total === 0) return out;
    const seg = total / k;
    for (let i = 0; i < k; i++) {
      const target = seg * i + Math.random() * seg;
      const slot = this.tree.sample(target);
      const item = slot >= 0 ? this.items[slot] : null;
      if (item) out.push(item);
    }
    return out;
  }

  updatePriority(id: string, priority: number): void {
    const slot = this.items.findIndex((x) => x?.id === id);
    if (slot < 0) return;
    this.items[slot] = { ...this.items[slot]!, priority };
    this.tree.update(slot, priority);
    this.persist();
  }

  size(): number {
    return this.items.filter((x) => x !== null).length;
  }

  list(): Experience[] {
    return this.items.filter((x): x is Experience => x !== null);
  }

  private lowestPriorityIndex(): number {
    let min = Infinity;
    let idx = 0;
    this.items.forEach((it, i) => {
      if (it && it.priority < min) {
        min = it.priority;
        idx = i;
      }
    });
    return idx;
  }

  private persist(): void {
    writeFileSync(this.path, JSON.stringify(this.items, null, 2));
  }

  private load(): void {
    if (!existsSync(this.path)) return;
    const arr = JSON.parse(readFileSync(this.path, "utf8")) as (Experience | null)[];
    arr.forEach((it, i) => {
      if (i >= this.capacity) return;
      this.items[i] = it;
      if (it) this.tree.update(i, it.priority);
    });
  }
}
