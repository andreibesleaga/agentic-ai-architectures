import { describe, it, expect } from "vitest";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

describe("E2E: SSE Protocol Compliance", () => {
  it("returns correct SSE headers", async () => {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "What is my warranty status?",
        clientId: "CLT-001",
      }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(res.headers.get("cache-control")).toContain("no-cache");
  });

  it("emits only valid SSE data lines", async () => {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "My laptop screen is broken",
        clientId: "CLT-001",
      }),
    });

    const text = await res.text();
    const lines = text.split("\n").filter((l) => l.trim().length > 0);

    // Every non-empty line should be a "data: ..." SSE line
    for (const line of lines) {
      expect(line).toMatch(/^data: /);
    }
  });

  it("emits valid JSON in each SSE data payload", async () => {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "I need a technician",
        clientId: "CLT-003",
      }),
    });

    const text = await res.text();
    const dataLines = text
      .split("\n\n")
      .filter((chunk) => chunk.startsWith("data: "));

    expect(dataLines.length).toBeGreaterThan(0);

    for (const line of dataLines) {
      const json = line.replace("data: ", "");
      expect(() => JSON.parse(json)).not.toThrow();
    }
  });

  it("every event has a type field", async () => {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Check my warranty",
        clientId: "CLT-001",
      }),
    });

    const text = await res.text();
    const events = text
      .split("\n\n")
      .filter((chunk) => chunk.startsWith("data: "))
      .map((chunk) => JSON.parse(chunk.replace("data: ", "")));

    for (const event of events) {
      expect(event).toHaveProperty("type");
      expect(typeof event.type).toBe("string");
    }
  });

  it("stream terminates (connection closes)", async () => {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Hello",
        clientId: "CLT-001",
      }),
    });

    // If we can await res.text(), the stream has properly terminated
    const text = await res.text();
    expect(text.length).toBeGreaterThan(0);
  });
});
