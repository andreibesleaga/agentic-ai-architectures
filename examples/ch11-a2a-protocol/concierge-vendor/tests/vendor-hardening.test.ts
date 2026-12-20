// Offline, deterministic checks for the Vendor's request handling: token comparison,
// body size cap and error text. Everything runs in-process on 127.0.0.1.

import { describe, test, expect, beforeAll, afterAll, vi } from 'vitest';
import { startVendor, type VendorHandle } from '../src/vendor.ts';

const TOKEN = 'secret-token';
const MAX_BODY_BYTES = 1_048_576;

let vendor: VendorHandle;

beforeAll(async () => {
  vendor = await startVendor({ port: 0, bearerToken: TOKEN });
});

afterAll(async () => {
  await vendor.close();
});

function post(body: string, token = TOKEN): Promise<Response> {
  return fetch(`${vendor.baseUrl}/a2a`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body,
  });
}

describe('bearer token check', () => {
  test('accepts the exact token', async () => {
    const res = await post('not json');
    expect(res.status).toBe(400); // past the auth gate, then invalid JSON
  });

  test.each([
    ['same length, one character different', 'secret-tokeN'],
    ['shorter prefix of the token', 'secret'],
    ['longer than the token', `${TOKEN}-extra`],
    ['empty token', ''],
  ])('rejects %s', async (_label, token) => {
    const res = await post('{}', token);
    expect(res.status).toBe(401);
  });
});

describe('request body cap', () => {
  test('refuses a body over the cap with 413', async () => {
    const res = await post('x'.repeat(MAX_BODY_BYTES + 1));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'payload too large' });
  });

  test('still accepts a normal request', async () => {
    const res = await post(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'message/send',
        params: { message: { messageId: 'm1', role: 'user', parts: [{ kind: 'data', data: { productId: 'SKU-1' } }] } },
      }),
    );
    expect(res.status).toBe(200);
  });
});

describe('error text', () => {
  test('an internal failure returns a fixed message, not the exception text', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await post(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'message/send' })); // no params
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'internal error' });
    expect(log).toHaveBeenCalled(); // the detail goes to the local log only
    log.mockRestore();
  });
});
