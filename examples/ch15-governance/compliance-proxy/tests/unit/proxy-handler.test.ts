import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ProxyHandler } from "../../src/adapters/proxy-handler";
import { Config } from "../../src/config";
import { ICircuitBreaker } from "../../src/domain/circuit-breaker";

function makeConfig(overrides: Partial<Config> = {}): Config {
  return {
    port: 8080,
    upstreamUrl: "https://api.openai.com",
    upstreamApiKey: "test-key",
    jwtSecret: "test-secret",
    policyFile: "./policies.yml",
    auditLogFile: "./audit.jsonl",
    agentTlsTerminated: false,
    auditLogEncryptedAtRest: false,
    tlsKeyFile: undefined,
    tlsCertFile: undefined,
    circuitBreakerThreshold: 10,
    circuitBreakerWindowMs: 60_000,
    rateLimitMax: 60,
    rateLimitWindowMs: 60_000,
    ...overrides,
  };
}

describe("ProxyHandler", () => {
  const originalFetch = global.fetch;
  let circuitBreaker: ICircuitBreaker;

  beforeEach(() => {
    circuitBreaker = {
      isOpen: vi.fn(),
      recordSuccess: vi.fn(),
      recordFailure: vi.fn(),
    };
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("forwards successful responses and records success", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      text: async () => JSON.stringify({ ok: true }),
    } as Response);

    const handler = new ProxyHandler(makeConfig(), circuitBreaker, true);
    const response = await handler.forward('{"model":"gpt-4o"}', "gpt-4o");

    expect(response.status).toBe(200);
    expect(response.headers["X-AI-Provider"]).toBe("openai");
    expect(global.fetch).toHaveBeenCalledWith(
      "https://api.openai.com/v1/chat/completions",
      expect.objectContaining({ method: "POST" }),
    );
    expect(circuitBreaker.recordSuccess).toHaveBeenCalledOnce();
    expect(circuitBreaker.recordFailure).not.toHaveBeenCalled();
  });

  it("reuses upstream base URLs that already end with /v1", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      text: async () => JSON.stringify({ ok: true }),
    } as Response);

    const handler = new ProxyHandler(makeConfig({ upstreamUrl: "https://openrouter.ai/api/v1" }), circuitBreaker, true);
    await handler.forward('{"model":"gpt-4o"}', "gpt-4o");

    expect(global.fetch).toHaveBeenCalledWith(
      "https://openrouter.ai/api/v1/chat/completions",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("records failure for non-success upstream responses", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      headers: new Headers({ "content-type": "application/json" }),
      text: async () => JSON.stringify({ error: "bad gateway" }),
    } as Response);

    const handler = new ProxyHandler(makeConfig({ upstreamUrl: "https://openrouter.ai/api" }), circuitBreaker, true);
    const response = await handler.forward('{"model":"gpt-4o"}', "gpt-4o");

    expect(response.status).toBe(502);
    expect(response.headers["X-AI-Provider"]).toBe("openrouter");
    expect(response.body).toEqual({ error: "bad gateway" });
    expect(circuitBreaker.recordFailure).toHaveBeenCalledOnce();
  });

  it("sanitizes non-JSON upstream error bodies and preserves the upstream status", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      headers: new Headers({ "content-type": "text/html" }),
      text: async () => "<!DOCTYPE html><html><body>Not Found</body></html>",
    } as Response);

    const handler = new ProxyHandler(makeConfig(), circuitBreaker, true);
    const response = await handler.forward('{"model":"gpt-4o"}', "gpt-4o");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: "UpstreamError",
      message: 'Upstream returned status 404 with non-JSON content type "text/html"',
    });
    expect(circuitBreaker.recordFailure).toHaveBeenCalledOnce();
  });

  it("rejects successful non-JSON upstream bodies as bad gateway responses", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "text/html" }),
      text: async () => "<!DOCTYPE html><html><body>OK</body></html>",
    } as Response);

    const handler = new ProxyHandler(makeConfig(), circuitBreaker, false);

    await expect(handler.forward('{"model":"gpt-4o"}', "gpt-4o")).rejects.toMatchObject({
      name: "BadGateway",
      statusCode: 502,
      message: 'Upstream returned unexpected non-JSON content type "text/html"',
    });
    expect(circuitBreaker.recordFailure).toHaveBeenCalledOnce();
    expect(circuitBreaker.recordSuccess).not.toHaveBeenCalled();
  });

  it("maps upstream transport failures to bad gateway and records failure", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("network down"));

    const handler = new ProxyHandler(makeConfig(), circuitBreaker, false);

    await expect(handler.forward('{"model":"gpt-4o"}', "gpt-4o")).rejects.toMatchObject({
      name: "BadGateway",
      statusCode: 502,
      message: "Upstream request failed",
    });
    expect(circuitBreaker.recordFailure).toHaveBeenCalledOnce();
  });

  it("refuses an upstream response whose declared length is over the cap, and releases its body", async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json", "content-length": "2000000" }),
      body: { cancel },
      text: async () => "{}",
    } as unknown as Response);

    const handler = new ProxyHandler(makeConfig(), circuitBreaker, true);

    await expect(handler.forward('{"model":"gpt-4o"}', "gpt-4o")).rejects.toThrow("Upstream response too large");
    expect(cancel).toHaveBeenCalledOnce();
    expect(circuitBreaker.recordFailure).toHaveBeenCalledOnce();
  });

  it("stops reading an upstream stream once it passes the cap", async () => {
    const chunk = new Uint8Array(600_000).fill(97);
    let reads = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        reads += 1;
        controller.enqueue(chunk); // never ends by itself
      },
    });
    global.fetch = vi.fn().mockResolvedValue(
      new Response(body, { status: 200, headers: { "content-type": "application/json" } }),
    );

    const handler = new ProxyHandler(makeConfig(), circuitBreaker, true);

    await expect(handler.forward('{"model":"gpt-4o"}', "gpt-4o")).rejects.toThrow("Upstream response too large");
    expect(reads).toBeLessThan(5);
  });

  it("reads an upstream stream that is within the cap", async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } }),
    );

    const handler = new ProxyHandler(makeConfig(), circuitBreaker, true);
    const response = await handler.forward('{"model":"gpt-4o"}', "gpt-4o");

    expect(response.body).toEqual({ ok: true });
  });
});