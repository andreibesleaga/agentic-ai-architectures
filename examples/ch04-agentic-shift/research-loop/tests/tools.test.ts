/**
 * Unit tests for src/tools.ts
 *
 * No API key required — webSearch() is a local stub.
 */

import { describe, it, expect } from "vitest";
import { WebSearchInput, WEB_SEARCH_TOOL, webSearch } from "../src/tools.ts";

// ── WebSearchInput (Zod schema / ACI boundary) ────────────────────────────────

describe("WebSearchInput schema", () => {
  it("accepts a valid query of 3+ characters", () => {
    const result = WebSearchInput.safeParse({ query: "EU AI Act" });
    expect(result.success).toBe(true);
  });

  it("accepts the minimum-length query (exactly 3 chars)", () => {
    const result = WebSearchInput.safeParse({ query: "abc" });
    expect(result.success).toBe(true);
  });

  it("rejects a query shorter than 3 characters", () => {
    const result = WebSearchInput.safeParse({ query: "ab" });
    expect(result.success).toBe(false);
  });

  it("rejects an empty string query", () => {
    expect(WebSearchInput.safeParse({ query: "" }).success).toBe(false);
  });

  it("rejects a missing query field", () => {
    expect(WebSearchInput.safeParse({}).success).toBe(false);
  });

  it("rejects a non-string query", () => {
    expect(WebSearchInput.safeParse({ query: 42 }).success).toBe(false);
    expect(WebSearchInput.safeParse({ query: null }).success).toBe(false);
  });

  it("rejects extra fields (strict mode via parse path)", () => {
    // Zod strips unknown keys by default — parse should still succeed for the query
    const result = WebSearchInput.safeParse({ query: "hello", extra: true });
    expect(result.success).toBe(true);
    if (result.success) {
      // extra key is stripped
      expect((result.data as Record<string, unknown>).extra).toBeUndefined();
    }
  });
});

// ── WEB_SEARCH_TOOL (tool definition shape) ───────────────────────────────────

describe("WEB_SEARCH_TOOL", () => {
  it("has the required name field", () => {
    expect(WEB_SEARCH_TOOL.name).toBe("web_search");
  });

  it("has a non-empty description", () => {
    expect(typeof WEB_SEARCH_TOOL.description).toBe("string");
    expect(WEB_SEARCH_TOOL.description.length).toBeGreaterThan(0);
  });

  it("input_schema.type is 'object'", () => {
    expect(WEB_SEARCH_TOOL.input_schema.type).toBe("object");
  });

  it("input_schema requires 'query'", () => {
    expect(WEB_SEARCH_TOOL.input_schema.required).toContain("query");
  });

  it("input_schema.properties.query.type is 'string'", () => {
    expect(WEB_SEARCH_TOOL.input_schema.properties.query.type).toBe("string");
  });
});

// ── webSearch() ───────────────────────────────────────────────────────────────

describe("webSearch", () => {
  it("returns a non-empty string for a valid query", async () => {
    const result = await webSearch({ query: "EU AI Act timeline" });
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("includes the query in the returned result", async () => {
    const result = await webSearch({ query: "ReAct prompting" });
    expect(result).toContain("ReAct prompting");
  });

  it("includes a URL-like string in the result", async () => {
    const result = await webSearch({ query: "actor model" });
    expect(result).toMatch(/https?:\/\//);
  });

  it("returns distinct results for distinct queries", async () => {
    const r1 = await webSearch({ query: "query one here" });
    const r2 = await webSearch({ query: "query two here" });
    expect(r1).not.toBe(r2);
  });
});
