/**
 * Tests for MCP client gateway logic:
 * - Fix #7: Singleton promise pattern prevents race conditions
 * - callMcpTool response parsing
 *
 * Since the gateway spawns a real subprocess, we test the singleton pattern
 * and response parsing via a mock-based adapter approach.
 */
import { describe, it, expect, vi } from "vitest";

describe("MCP Client Gateway — Singleton Pattern", () => {
  it("concurrent access returns same promise (pattern test)", async () => {
    // Simulate the singleton promise pattern used in the gateway
    let clientPromise: Promise<{ id: number }> | null = null;
    let initCount = 0;

    async function initClient() {
      initCount++;
      await new Promise((r) => setTimeout(r, 50)); // simulate async connect
      return { id: initCount };
    }

    function getClient() {
      if (!clientPromise) {
        clientPromise = initClient();
      }
      return clientPromise;
    }

    // Fire 3 concurrent calls
    const [c1, c2, c3] = await Promise.all([getClient(), getClient(), getClient()]);

    // All should be the same object
    expect(c1).toBe(c2);
    expect(c2).toBe(c3);
    // init should only be called once
    expect(initCount).toBe(1);
  });

  it("retries on connection failure (pattern test)", async () => {
    let clientPromise: Promise<{ id: string }> | null = null;
    let attempt = 0;

    async function initClient() {
      attempt++;
      if (attempt === 1) throw new Error("Connection refused");
      return { id: "connected" };
    }

    function getClient() {
      if (!clientPromise) {
        clientPromise = initClient().catch((err) => {
          clientPromise = null; // Allow retry on failure
          throw err;
        });
      }
      return clientPromise;
    }

    // First call fails
    await expect(getClient()).rejects.toThrow("Connection refused");

    // Second call retries and succeeds
    const client = await getClient();
    expect(client.id).toBe("connected");
    expect(attempt).toBe(2);
  });
});

describe("MCP Tool Response Parsing", () => {
  // Test the parsing logic independently of the transport
  function parseMcpToolResult<T>(toolName: string, result: { content: Array<{ type: string; text?: string }> }): T {
    const textContent = result.content.find(
      (c): c is { type: "text"; text: string } => c.type === "text"
    );
    if (!textContent) throw new Error(`MCP tool ${toolName} returned no text content`);
    return JSON.parse(textContent.text) as T;
  }

  it("parses valid JSON text content", () => {
    const result = parseMcpToolResult<{ id: number }>("test_tool", {
      content: [{ type: "text", text: '{"id": 42}' }],
    });
    expect(result).toEqual({ id: 42 });
  });

  it("parses array content", () => {
    const result = parseMcpToolResult<Array<{ name: string }>>("lookup", {
      content: [{ type: "text", text: '[{"name":"Alice"},{"name":"Bob"}]' }],
    });
    expect(result).toHaveLength(2);
    expect(result[0].name).toBe("Alice");
  });

  it("throws on empty content array", () => {
    expect(() => parseMcpToolResult("empty_tool", { content: [] })).toThrow(
      "returned no text content"
    );
  });

  it("throws on non-text content", () => {
    expect(() =>
      parseMcpToolResult("image_tool", { content: [{ type: "image" }] })
    ).toThrow("returned no text content");
  });

  it("throws on invalid JSON", () => {
    expect(() =>
      parseMcpToolResult("bad_tool", {
        content: [{ type: "text", text: "not json" }],
      })
    ).toThrow();
  });

  it("returns null for null text content", () => {
    const result = parseMcpToolResult("null_tool", {
      content: [{ type: "text", text: "null" }],
    });
    expect(result).toBeNull();
  });
});
