import { tavily } from '@tavily/core';
import FirecrawlApp from '@mendable/firecrawl-js';

const firecrawl = new FirecrawlApp({ apiKey: process.env.FIRECRAWL_API_KEY! });
const search = tavily({ apiKey: process.env.TAVILY_API_KEY! });

export async function gatherIntelligence(url: string): Promise<{ docs: string; news: string }> {
  const scrape = await firecrawl.scrapeUrl(`${url}/security`, { formats: ['markdown'] });
  const newsResult = await search.search(
    `security breaches or data leaks for ${url}`,
    { searchDepth: 'advanced' }
  );

  // scrapeUrl returns ErrorResponse | ScrapeResponse — check for success before accessing markdown
  const docs =
    scrape.success && 'markdown' in scrape && scrape.markdown
      ? scrape.markdown
      : 'No security docs found.';

  return {
    docs,
    news: newsResult.results.map((r) => r.content).join('\n'),
  };
}
