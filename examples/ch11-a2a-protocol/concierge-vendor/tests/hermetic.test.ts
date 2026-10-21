// The default test run must be hermetic: a provider key (even one paired with a retired or bogus
// model ID) exported in the developer's shell must not reach OpenRouter or flip any assertion.
// `src/test-setup.ts` strips the key unless RUN_LIVE_TESTS=1; `src/test.ts` imports it first.
// Here a fake key + bogus model are put into process.env, the setup is applied, and the whole
// Concierge -> Vendor path runs in-process with `fetch` wrapped so any call to a host other than
// the local Vendor fails the test.

import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { applyTestEnv } from '../src/test-setup.ts';
import { summarizeInventory, templateSummary } from '../src/llm.ts';
import { startVendor } from '../src/vendor.ts';
import { runConcierge } from '../src/concierge.ts';
import type { TextPart } from '../src/types.ts';

const KEYS = ['OPENROUTER_API_KEY', 'OPENROUTER_MODEL', 'RUN_LIVE_TESTS'] as const;
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
const realFetch = globalThis.fetch;
let external: string[];

beforeEach(() => {
  external = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
      external.push(url.href);
      throw new Error(`network call to ${url.host} in a hermetic test`);
    }
    return realFetch(input, init);
  }) as typeof fetch;
  process.env.OPENROUTER_API_KEY = 'fake';
  process.env.OPENROUTER_MODEL = 'retired/model';
  delete process.env.RUN_LIVE_TESTS;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe('hermetic test environment', () => {
  test('a fake key + bogus model in the shell is stripped unless RUN_LIVE_TESTS=1', () => {
    applyTestEnv(process.env);
    expect(process.env.OPENROUTER_API_KEY).toBeUndefined();

    const live: NodeJS.ProcessEnv = { OPENROUTER_API_KEY: 'k', RUN_LIVE_TESTS: '1' };
    applyTestEnv(live);
    expect(live.OPENROUTER_API_KEY).toBe('k');
  });

  test('the suite path uses the deterministic template end to end, with no network', async () => {
    applyTestEnv(process.env);
    const facts = { productId: 'SKU-42', inStock: 42, leadTimeDays: 3 };
    expect(await summarizeInventory(facts)).toBe(templateSummary(facts));

    const vendor = await startVendor({ port: 0, bearerToken: 'test-token' });
    try {
      const result = await runConcierge({ baseUrl: vendor.baseUrl, bearer: 'test-token', productId: 'SKU-42' });
      const text = result.artifact.parts.find((p): p is TextPart => p.kind === 'text');
      expect(text?.text).toBe(templateSummary(facts));
    } finally {
      await vendor.close();
    }
    expect(external).toEqual([]);
  });
});
