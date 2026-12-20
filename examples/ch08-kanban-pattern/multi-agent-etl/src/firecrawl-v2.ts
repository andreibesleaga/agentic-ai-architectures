// The KaibanJS `Firecrawl` tool, pointed at Firecrawl's v2 API.
//
// `@kaibanjs/tools` 0.8.0 (the newest release) posts to
// `https://api.firecrawl.dev/v1/scrape`. Firecrawl retired the v1 API on
// 10 December 2026 (HTTP 410 after that). v2 takes the same request and returns
// the same reply for this call, so only the address changes. This subclass keeps
// the tool's name, schema, description and return strings, and replaces the one
// method that makes the request. Remove this file when `@kaibanjs/tools` ships
// a release that calls v2, and import `Firecrawl` from the package again.
import { createRequire } from 'node:module';

// The CommonJS build, for the reason given in `index.ts`.
const { Firecrawl: KaibanFirecrawl } = createRequire(import.meta.url)('@kaibanjs/tools');

export const FIRECRAWL_SCRAPE_URL = 'https://api.firecrawl.dev/v2/scrape';

const TIMEOUT_MS = 60_000;

export class Firecrawl extends KaibanFirecrawl {
    async _call(input: { url: string }): Promise<string> {
        try {
            const response = await fetch(FIRECRAWL_SCRAPE_URL, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ url: input.url, formats: [this.format] }),
                signal: AbortSignal.timeout(TIMEOUT_MS)
            });
            if (!response.ok) {
                const kind = response.status >= 500 ? 'Server Error' : 'Client Error';
                return `API request failed: ${kind} (${response.status})`;
            }
            const reply = await response.json();
            return reply?.data?.[this.format] || 'The API returned an empty response.';
        } catch (error) {
            // The detail stays in the local log; the agent (and the model) only see a fixed message.
            console.error('Firecrawl request failed:', error);
            return 'An unexpected error occurred.';
        }
    }
}
