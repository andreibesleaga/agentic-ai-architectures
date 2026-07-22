import { tavily } from '@tavily/core';
import { Firecrawl } from '@mendable/firecrawl-js';

export interface Intelligence {
  docs: string;
  news: string;
}

// Deterministic canned intelligence used when API keys are absent, so the demo
// and CLI run fully offline. The docs intentionally mention MFA + SOC2 but omit
// AES-256 and a vulnerability-disclosure program, producing two compliance gaps.
export function offlineIntelligence(url: string): Intelligence {
  const host = url.replace(/^https?:\/\//, '').replace(/\/$/, '') || 'the vendor';
  return {
    docs:
      `# Security Overview for ${host}\n\n` +
      'We enforce Multi-Factor Authentication (MFA) for all administrative accounts. ' +
      'Our platform is SOC2 Type II certified and audited annually. Data in transit is ' +
      'protected with TLS 1.3, and access is governed by role-based permissions.',
    news:
      `No confirmed data breaches were found for ${host} in the last 24 months. ` +
      'One low-severity dependency vulnerability was disclosed and patched.',
  };
}

export async function gatherIntelligence(url: string): Promise<Intelligence> {
  const firecrawlKey = process.env.FIRECRAWL_API_KEY;
  const tavilyKey = process.env.TAVILY_API_KEY;

  // Keyless offline fallback — no external calls, deterministic results.
  if (!firecrawlKey || !tavilyKey) {
    return offlineIntelligence(url);
  }

  // Construct clients lazily inside the function so a missing key surfaces here
  // (as a clear branch) instead of crashing at module import time.
  const firecrawl = new Firecrawl({ apiKey: firecrawlKey });
  const search = tavily({ apiKey: tavilyKey });

  // The page scrape and the breach search are independent — run concurrently.
  // Per the repo convention, a *failed* live call (e.g. an unreachable demo URL,
  // rate limit, or transient outage) degrades to the same deterministic fallback
  // rather than crashing the pipeline — "key present but the call fails → fallback".
  try {
    const [scrape, newsResult] = await Promise.all([
      firecrawl.scrape(`${url}/security`, { formats: ['markdown'] }),
      search.search(`security breaches or data leaks for ${url}`, { searchDepth: 'advanced' }),
    ]);

    const docs = scrape.markdown ?? 'No security docs found.';
    const news =
      newsResult.results.map((r) => r.content).join('\n') || 'No breach intelligence found.';

    return { docs, news };
  } catch (err) {
    console.warn(
      `[auditor] live intelligence gathering failed (${(err as Error).message.split('\n')[0]}); ` +
        'falling back to deterministic offline intelligence.',
    );
    return offlineIntelligence(url);
  }
}
