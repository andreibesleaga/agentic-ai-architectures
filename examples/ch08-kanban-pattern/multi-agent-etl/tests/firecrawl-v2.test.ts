import { afterEach, describe, expect, test, vi } from 'vitest';
import { Firecrawl, FIRECRAWL_SCRAPE_URL } from '../src/firecrawl-v2.js';

// No network: `fetch` is replaced in every test.
function stubFetch(reply: Response | Error) {
  const fetchMock = vi.fn(async () => {
    if (reply instanceof Error) throw reply;
    return reply;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Firecrawl tool on the v2 API', () => {
  test('posts the scrape request to /v2/scrape with the key and the format', async () => {
    const fetchMock = stubFetch(json({ success: true, data: { markdown: '| item | price |' } }));
    const tool = new Firecrawl({ apiKey: 'fc-test' });

    const result = await tool._call({ url: 'https://example.com/pricing.xlsx' });

    expect(result).toBe('| item | price |');
    expect(FIRECRAWL_SCRAPE_URL).toBe('https://api.firecrawl.dev/v2/scrape');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.firecrawl.dev/v2/scrape');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer fc-test');
    expect(JSON.parse(init.body as string)).toEqual({
      url: 'https://example.com/pricing.xlsx',
      formats: ['markdown']
    });
  });

  test('keeps the tool name and schema of the KaibanJS tool', () => {
    const tool = new Firecrawl({ apiKey: 'fc-test' });

    expect(tool.name).toBe('firecrawl');
    expect(tool.schema.safeParse({ url: 'https://example.com' }).success).toBe(true);
    expect(tool.schema.safeParse({}).success).toBe(false);
  });

  test('reports a retired or refused endpoint as a client error', async () => {
    stubFetch(json({ success: false, error: 'Gone' }, 410));

    const result = await new Firecrawl({ apiKey: 'fc-test' })._call({ url: 'https://example.com' });

    expect(result).toBe('API request failed: Client Error (410)');
  });

  test('reports a provider failure as a server error', async () => {
    stubFetch(json({ success: false, error: 'boom' }, 503));

    const result = await new Firecrawl({ apiKey: 'fc-test' })._call({ url: 'https://example.com' });

    expect(result).toBe('API request failed: Server Error (503)');
  });

  test('says so when the reply carries no content', async () => {
    stubFetch(json({ success: true, data: {} }));

    const result = await new Firecrawl({ apiKey: 'fc-test' })._call({ url: 'https://example.com' });

    expect(result).toBe('The API returned an empty response.');
  });

  test('returns a message instead of throwing when the network fails', async () => {
    stubFetch(new Error('network unreachable'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await new Firecrawl({ apiKey: 'fc-test' })._call({ url: 'https://example.com' });

    expect(result).toBe('An unexpected error occurred.'); // the error text is not echoed to the agent
    expect(log).toHaveBeenCalled(); // it goes to the local log only
    log.mockRestore();
  });
});
