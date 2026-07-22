/**
 * HybridMemoryVault: in-memory implementation of the AgentMemoryVault
 * pattern from ch05 5.4.
 *
 * The chapter's production version uses pgvector inside PostgreSQL.
 * This implementation replaces the SQL query with pure TypeScript,
 * preserving the identical alpha/beta/gamma hybrid scoring algorithm:
 *
 *   score = (alpha × cosine_similarity)
 *         + (beta × exp(-lambda × age_in_seconds))   // recency decay
 *         + (gamma × (importance / 10))              // explicit importance
 *
 * Tunable hyperparameters of the agent's "psyche" (ch05 5.4 commentary):
 *   alpha = 0.70  semantic relevance — how well the memory matches the query
 *   beta = 0.20   temporal recency  — newer memories score higher
 *   gamma = 0.10  explicit weight   — memories marked important are boosted
 */

export interface MemoryEntry {
  id: string;
  content: string;
  embedding: number[];
  importance: number;   // 1–10
  createdAt: number;    // Unix ms
}

export interface RetrievedMemory {
  entry: MemoryEntry;
  hybridScore: number;
  cosineSimilarity: number;
  recencyDecay: number;
}

// Decay constant lambda: matches ch05's pgvector formula exp(-0.00005 * ageInSeconds).
// Exported (read-only) so tests can assert the exact recency term with a fake clock
// instead of duplicating the magic number.
export const DECAY_LAMBDA = 0.00005;

// Hyperparameters: same constants as ch05 5.4.
export const ALPHA = 0.70; // semantic relevance
export const BETA  = 0.20; // temporal recency
export const GAMMA = 0.10; // explicit importance

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error('Vector dimension mismatch');
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot   += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export class HybridMemoryVault {
  private memories: MemoryEntry[] = [];
  private nextId = 1;
  private readonly now: () => number;

  /**
   * @param now Clock seam — defaults to the wall clock (`Date.now`). Tests
   * inject a fake/advanceable clock so recency decay can be asserted
   * deterministically instead of depending on real elapsed wall-clock time.
   */
  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  public store(
    content: string,
    embedding: number[],
    importance = 1
  ): string {
    const id = `mem_${this.nextId++}`;
    this.memories.push({ id, content, embedding, importance, createdAt: this.now() });
    return id;
  }

  /**
   * Hybrid retrieval: cosine similarity + exponential recency decay
   * + explicit importance weighting, computed in a single pass.
   * Mirrors the SQL query in AgentMemoryVault.retrieveRelevantContext (ch05 5.4).
   */
  public retrieve(queryEmbedding: number[], limit = 5): RetrievedMemory[] {
    const now = this.now();

    const scored = this.memories.map(entry => {
      const ageInSeconds = (now - entry.createdAt) / 1000;
      const similarity   = cosineSimilarity(queryEmbedding, entry.embedding);
      const recency      = Math.exp(-DECAY_LAMBDA * ageInSeconds);
      const importanceW  = entry.importance / 10;

      const hybridScore =
        ALPHA * similarity +
        BETA  * recency    +
        GAMMA * importanceW;

      return { entry, hybridScore, cosineSimilarity: similarity, recencyDecay: recency };
    });

    return scored
      .sort((a, b) => b.hybridScore - a.hybridScore)
      .slice(0, limit);
  }

  public size(): number {
    return this.memories.length;
  }

  public purge(): void {
    this.memories = [];
    this.nextId = 1;
  }
}
