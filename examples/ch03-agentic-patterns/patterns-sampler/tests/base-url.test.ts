/**
 * Base URL seam: `OPENROUTER_BASE_URL` is read when set, and the default is
 * unchanged. No network: the client is only constructed, never called.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { OpenRouterLlm, openRouterBaseUrl } from "../src/llm.ts";

const saved = process.env.OPENROUTER_BASE_URL;
afterEach(() => {
  if (saved === undefined) delete process.env.OPENROUTER_BASE_URL;
  else process.env.OPENROUTER_BASE_URL = saved;
});

describe("OPENROUTER_BASE_URL", () => {
  test("defaults to OpenRouter when unset", () => {
    delete process.env.OPENROUTER_BASE_URL;
    expect(openRouterBaseUrl()).toBe("https://openrouter.ai/api/v1");
    expect(new OpenRouterLlm("k")["client"].baseURL).toBe("https://openrouter.ai/api/v1");
  });

  test("is read from the environment when set", () => {
    process.env.OPENROUTER_BASE_URL = "http://localhost:11434/v1";
    expect(openRouterBaseUrl()).toBe("http://localhost:11434/v1");
    expect(new OpenRouterLlm("k")["client"].baseURL).toBe("http://localhost:11434/v1");
  });

  test("accepts https to any host and http to this machine only", () => {
    process.env.OPENROUTER_BASE_URL = "https://gateway.example.org/v1";
    expect(openRouterBaseUrl()).toBe("https://gateway.example.org/v1");
    process.env.OPENROUTER_BASE_URL = "http://127.0.0.1:11434/v1";
    expect(openRouterBaseUrl()).toBe("http://127.0.0.1:11434/v1");
  });

  test("refuses plain http to another host, so the key is never sent in clear", () => {
    process.env.OPENROUTER_BASE_URL = "http://gateway.example.org/v1";
    expect(() => openRouterBaseUrl()).toThrow("must use https");
  });
});
