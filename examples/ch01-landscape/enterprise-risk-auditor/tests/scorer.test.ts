import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { offlineRiskScore, scoreVendorRisk } from '../lib/services/scorer';

describe('offlineRiskScore', () => {
  it('is deterministic and clamps within 0–100', () => {
    const a = offlineRiskScore({ complianceGaps: ['g1', 'g2'], breachNews: 'No breaches found.' });
    const b = offlineRiskScore({ complianceGaps: ['g1', 'g2'], breachNews: 'No breaches found.' });
    expect(a).toEqual(b);
    expect(a.score).toBeGreaterThanOrEqual(0);
    expect(a.score).toBeLessThanOrEqual(100);
  });

  it('penalizes each compliance gap', () => {
    const none = offlineRiskScore({ complianceGaps: [], breachNews: 'No breaches found.' });
    const two = offlineRiskScore({ complianceGaps: ['g1', 'g2'], breachNews: 'No breaches found.' });
    expect(two.score).toBeGreaterThan(none.score);
  });

  it('adds risk when active breach signals are present', () => {
    const clean = offlineRiskScore({ complianceGaps: ['g1'], breachNews: 'No confirmed data breaches.' });
    const breached = offlineRiskScore({ complianceGaps: ['g1'], breachNews: 'Major data breach exposed 2M records.' });
    expect(breached.score).toBeGreaterThan(clean.score);
  });

  it('never exceeds 100 even with many gaps', () => {
    const many = offlineRiskScore({
      complianceGaps: Array.from({ length: 10 }, (_, i) => `gap-${i}`),
      breachNews: 'Breach leaked credentials.',
    });
    expect(many.score).toBe(100);
  });
});

describe('scoreVendorRisk', () => {
  const original = process.env.OPENAI_API_KEY;
  beforeEach(() => {
    vi.stubEnv('OPENAI_API_KEY', '');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    if (original !== undefined) process.env.OPENAI_API_KEY = original;
  });

  it('uses the offline heuristic when no OpenAI key is set', async () => {
    const result = await scoreVendorRisk({ complianceGaps: ['g1'], breachNews: 'No breaches found.' });
    expect(result.rationale).toContain('Offline heuristic');
    expect(typeof result.score).toBe('number');
  });
});
