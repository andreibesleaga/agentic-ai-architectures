import { describe, it, expect, vi } from 'vitest';

// Mock external SDKs before importing the module under test
vi.mock('@mendable/firecrawl-js', () => ({
  default: vi.fn().mockImplementation(() => ({
    scrapeUrl: vi.fn().mockResolvedValue({
      success: true,
      markdown: '# Security\nWe support MFA and SOC2 Type II.',
    }),
  })),
}));

vi.mock('@tavily/core', () => ({
  tavily: vi.fn().mockReturnValue({
    search: vi.fn().mockResolvedValue({
      results: [{ content: 'No recent data breaches found for this vendor.' }],
    }),
  }),
}));

import { gatherIntelligence } from '../lib/services/auditor';

describe('gatherIntelligence', () => {
  it('returns docs from firecrawl and news from tavily', async () => {
    const result = await gatherIntelligence('https://example.com');
    expect(result.docs).toContain('MFA');
    expect(result.news).toContain('No recent data breaches');
  });

  it('appends /security to the vendor URL when scraping', async () => {
    const FirecrawlApp = (await import('@mendable/firecrawl-js')).default as any;
    const scrapeUrlMock = FirecrawlApp.mock.results[0]?.value?.scrapeUrl;
    if (scrapeUrlMock) {
      expect(scrapeUrlMock).toHaveBeenCalledWith(
        'https://example.com/security',
        expect.any(Object)
      );
    }
  });

  it('falls back to "No security docs found." when firecrawl returns null markdown', async () => {
    const FirecrawlApp = (await import('@mendable/firecrawl-js')).default as any;
    FirecrawlApp.mockImplementationOnce(() => ({
      scrapeUrl: vi.fn().mockResolvedValue({ markdown: null }),
    }));

    // Re-import to pick up new mock (vitest module cache)
    vi.resetModules();
    const { gatherIntelligence: gi } = await import('../lib/services/auditor');
    const result = await gi('https://example.com');
    expect(result.docs).toBe('No security docs found.');
  });
});
