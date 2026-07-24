import { tavily } from '@tavily/core';
import FirecrawlApp from '@mendable/firecrawl-js';

// Built on first use, not at import time: these SDKs throw when their key is
// missing, and `next build` imports every route module to collect page data.
let firecrawlClient: FirecrawlApp | undefined;
let searchClient: ReturnType<typeof tavily> | undefined;

function getFirecrawl(): FirecrawlApp {
  firecrawlClient ??= new FirecrawlApp({ apiKey: process.env.FIRECRAWL_API_KEY! });
  return firecrawlClient;
}

function getSearch(): ReturnType<typeof tavily> {
  searchClient ??= tavily({ apiKey: process.env.TAVILY_API_KEY! });
  return searchClient;
}

export async function gatherIntelligence(url: string): Promise<{ docs: string; news: string }> {
  const scrape = await getFirecrawl().scrapeUrl(`${url}/security`, { formats: ['markdown'] });
  const newsResult = await getSearch().search(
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
