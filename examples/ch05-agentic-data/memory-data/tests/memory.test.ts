import { describe, it, expect, beforeEach } from 'vitest';
import { HybridMemoryVault, cosineSimilarity } from '../src/memory/hybrid-vault.js';

function makeVec(dims: number, value: number): number[] {
  return Array(dims).fill(value);
}

function makeUnitVec(dims: number, hotIndex: number): number[] {
  return Array.from({ length: dims }, (_, i) => (i === hotIndex ? 1 : 0));
}

describe('cosineSimilarity', () => {
  it('returns 1.0 for identical vectors', () => {
    const v = [1, 2, 3, 4];
    expect(cosineSimilarity(v, v)).toBeCloseTo(1.0);
  });

  it('returns 0.0 for orthogonal vectors', () => {
    const a = makeUnitVec(4, 0); // [1, 0, 0, 0]
    const b = makeUnitVec(4, 1); // [0, 1, 0, 0]
    expect(cosineSimilarity(a, b)).toBeCloseTo(0.0);
  });

  it('returns -1.0 for opposite unit vectors', () => {
    expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1.0);
  });

  it('returns 0 for a zero vector', () => {
    expect(cosineSimilarity([0, 0, 0], [1, 2, 3])).toBe(0);
  });

  it('throws for mismatched dimensions', () => {
    expect(() => cosineSimilarity([1, 2], [1, 2, 3])).toThrow('dimension mismatch');
  });
});

describe('HybridMemoryVault', () => {
  let vault: HybridMemoryVault;

  beforeEach(() => {
    vault = new HybridMemoryVault();
  });

  it('starts empty', () => {
    expect(vault.size()).toBe(0);
  });

  it('stores entries and increments size', () => {
    vault.store('memory one', makeVec(4, 0.5));
    vault.store('memory two', makeVec(4, 0.5));
    expect(vault.size()).toBe(2);
  });

  it('returns entries sorted by hybrid score descending', () => {
    // Store a highly similar memory and a dissimilar one
    vault.store('relevant', makeUnitVec(4, 0));
    vault.store('irrelevant', makeUnitVec(4, 1));

    const results = vault.retrieve(makeUnitVec(4, 0), 2);
    expect(results[0].entry.content).toBe('relevant');
    expect(results[1].entry.content).toBe('irrelevant');
    expect(results[0].hybridScore).toBeGreaterThan(results[1].hybridScore);
  });

  it('respects the limit parameter', () => {
    for (let i = 0; i < 10; i++) {
      vault.store(`memory ${i}`, makeVec(4, i * 0.1));
    }
    const results = vault.retrieve(makeVec(4, 0.5), 3);
    expect(results.length).toBe(3);
  });

  it('importance weighting boosts score for high-importance entries', () => {
    // Two entries with identical embeddings, different importance
    const vec = makeUnitVec(4, 0);
    vault.store('low importance', vec, 1);
    vault.store('high importance', vec, 10);

    const results = vault.retrieve(vec, 2);
    const high = results.find(r => r.entry.content === 'high importance')!;
    const low  = results.find(r => r.entry.content === 'low importance')!;
    expect(high.hybridScore).toBeGreaterThan(low.hybridScore);
  });

  it('hybrid score is bounded in a reasonable range', () => {
    vault.store('test', makeUnitVec(4, 0), 5);
    const results = vault.retrieve(makeUnitVec(4, 0), 1);
    expect(results[0].hybridScore).toBeGreaterThan(0);
    expect(results[0].hybridScore).toBeLessThanOrEqual(1.1); // alpha+beta+gamma = 1.0 max
  });

  it('purge clears all memories', () => {
    vault.store('one', makeVec(4, 1));
    vault.store('two', makeVec(4, 2));
    vault.purge();
    expect(vault.size()).toBe(0);
    expect(vault.retrieve(makeVec(4, 1))).toHaveLength(0);
  });

  it('cosineSimilarity field on retrieved result matches direct computation', () => {
    const stored = makeUnitVec(4, 0);
    const query  = makeUnitVec(4, 0);
    vault.store('test', stored);
    const [result] = vault.retrieve(query, 1);
    expect(result.cosineSimilarity).toBeCloseTo(cosineSimilarity(stored, query));
  });
});
