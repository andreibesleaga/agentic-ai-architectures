import { describe, it, expect, beforeEach } from 'vitest';
import { HybridMemoryVault, cosineSimilarity, DECAY_LAMBDA, BETA } from '../src/memory/hybrid-vault.js';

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

// ── recency decay (deterministic fake clock) ─────────────────────────────────
//
// Previously untested: nothing asserted that the exponential recency term in
// hybridScore actually decays as time passes. These tests inject a fake,
// manually-advanceable clock via the vault's `now` constructor param so the
// decay can be asserted exactly, with no dependence on real wall-clock time.

describe('HybridMemoryVault — recency decay', () => {
  it('recencyDecay is 1.0 at the moment of storage (zero elapsed age)', () => {
    let fakeNow = 1_000_000_000_000; // fixed epoch ms, arbitrary but stable
    const clockVault = new HybridMemoryVault(() => fakeNow);

    const vec = makeUnitVec(4, 0);
    clockVault.store('fresh memory', vec);

    const [result] = clockVault.retrieve(vec, 1);
    expect(result.recencyDecay).toBeCloseTo(1.0, 10);
  });

  it('recencyDecay shrinks monotonically as the fake clock advances', () => {
    let fakeNow = 1_000_000_000_000;
    const clockVault = new HybridMemoryVault(() => fakeNow);

    const vec = makeUnitVec(4, 0);
    clockVault.store('aging memory', vec);

    const [atT0] = clockVault.retrieve(vec, 1);

    // Advance the fake clock by one hour (3600 s) — no real time passes.
    fakeNow += 3600 * 1000;
    const [atT1Hour] = clockVault.retrieve(vec, 1);

    // Advance by one day total (24 h) from the original store.
    fakeNow = 1_000_000_000_000 + 24 * 3600 * 1000;
    const [atT1Day] = clockVault.retrieve(vec, 1);

    expect(atT1Hour.recencyDecay).toBeLessThan(atT0.recencyDecay);
    expect(atT1Day.recencyDecay).toBeLessThan(atT1Hour.recencyDecay);
  });

  it('recencyDecay matches exp(-DECAY_LAMBDA * ageInSeconds) exactly for a known elapsed age', () => {
    const storedAt = 1_000_000_000_000;
    let fakeNow = storedAt;
    const clockVault = new HybridMemoryVault(() => fakeNow);

    const vec = makeUnitVec(4, 0);
    clockVault.store('known-age memory', vec);

    const elapsedSeconds = 12_345;
    fakeNow = storedAt + elapsedSeconds * 1000;

    const [result] = clockVault.retrieve(vec, 1);
    const expectedDecay = Math.exp(-DECAY_LAMBDA * elapsedSeconds);
    expect(result.recencyDecay).toBeCloseTo(expectedDecay, 12);
  });

  it('the decayed recency term measurably lowers hybridScore relative to a fresh duplicate memory', () => {
    let fakeNow = 1_000_000_000_000;
    const clockVault = new HybridMemoryVault(() => fakeNow);
    const vec = makeUnitVec(4, 0);

    clockVault.store('old memory', vec, 5);
    // Advance a long time before storing the "fresh" duplicate so their
    // recency terms clearly diverge while similarity/importance stay equal.
    fakeNow += 30 * 24 * 3600 * 1000; // +30 days
    clockVault.store('fresh memory', vec, 5);

    const results = clockVault.retrieve(vec, 2);
    const oldEntry = results.find(r => r.entry.content === 'old memory')!;
    const freshEntry = results.find(r => r.entry.content === 'fresh memory')!;

    // Same similarity and importance — the only variable is recency decay —
    // so the entire hybridScore gap must equal BETA * (decay difference).
    expect(oldEntry.cosineSimilarity).toBeCloseTo(freshEntry.cosineSimilarity, 12);
    expect(oldEntry.recencyDecay).toBeLessThan(freshEntry.recencyDecay);
    expect(freshEntry.hybridScore - oldEntry.hybridScore).toBeCloseTo(
      BETA * (freshEntry.recencyDecay - oldEntry.recencyDecay),
      12
    );
  });
});
