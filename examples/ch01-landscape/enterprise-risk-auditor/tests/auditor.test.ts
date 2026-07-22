import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Hoist-safe mock handles (the `mock` prefix is required by vitest's vi.mock
// hoisting). Firecrawl v4 uses a `Firecrawl` class with a `scrape()` method that
// returns a Document; Tavily exposes `tavily().search()`.
const mockScrape = vi.fn();
const mockSearch = vi.fn();

vi.mock('@mendable/firecrawl-js', () => {
  // A regular function so `new Firecrawl()` is a valid constructor.
  function Firecrawl(this: Record<string, unknown>) {
    this.scrape = mockScrape;
  }
  return { Firecrawl, default: Firecrawl };
});

vi.mock('@tavily/core', () => ({
  tavily: () => ({ search: mockSearch }),
}));

import { gatherIntelligence } from '../lib/services/auditor';

beforeEach(() => {
  mockScrape
    .mockReset()
    .mockResolvedValue({ markdown: '# Security\nWe support MFA and SOC2 Type II.' });
  mockSearch
    .mockReset()
    .mockResolvedValue({ results: [{ content: 'No recent data breaches found for this vendor.' }] });
});

describe('gatherIntelligence — live API path (keys present)', () => {
  beforeEach(() => {
    vi.stubEnv('FIRECRAWL_API_KEY', 'fc-test');
    vi.stubEnv('TAVILY_API_KEY', 'tvly-test');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns docs from firecrawl and news from tavily', async () => {
    const result = await gatherIntelligence('https://example.com');
    expect(result.docs).toContain('MFA');
    expect(result.news).toContain('No recent data breaches');
  });

  it('appends /security to the vendor URL when scraping', async () => {
    await gatherIntelligence('https://example.com');
    expect(mockScrape).toHaveBeenCalledWith('https://example.com/security', expect.any(Object));
  });

  it('falls back to "No security docs found." when firecrawl returns null markdown', async () => {
    mockScrape.mockResolvedValueOnce({ markdown: null });
    const result = await gatherIntelligence('https://example.com');
    expect(result.docs).toBe('No security docs found.');
  });

  it('runs the scrape and the search concurrently', async () => {
    await gatherIntelligence('https://example.com');
    expect(mockScrape).toHaveBeenCalledTimes(1);
    expect(mockSearch).toHaveBeenCalledTimes(1);
  });
});

describe('gatherIntelligence — keyless offline fallback', () => {
  beforeEach(() => {
    // No API keys => deterministic canned intelligence, no SDK calls.
    vi.stubEnv('FIRECRAWL_API_KEY', '');
    vi.stubEnv('TAVILY_API_KEY', '');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns deterministic canned docs and news without keys', async () => {
    const result = await gatherIntelligence('https://acme.com');
    expect(result.docs).toContain('MFA');
    expect(result.docs).toContain('SOC2');
    expect(result.news).toContain('No confirmed data breaches');
  });

  it('makes no external SDK calls when keyless', async () => {
    await gatherIntelligence('https://acme.com');
    expect(mockScrape).not.toHaveBeenCalled();
    expect(mockSearch).not.toHaveBeenCalled();
  });

  it('is deterministic (same input -> same output)', async () => {
    const a = await gatherIntelligence('https://acme.com');
    const b = await gatherIntelligence('https://acme.com');
    expect(a).toEqual(b);
  });
});
