import { describe, it, expect } from "vitest";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

describe("E2E: Concurrent Access", () => {
  it("handles 3 simultaneous chat requests across domains", async () => {
    const requests = [
      fetch(`${BASE_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "My laptop screen is cracked",
          clientId: "CLT-001",
        }),
      }),
      fetch(`${BASE_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "I want a refund",
          clientId: "CLT-002",
        }),
      }),
      fetch(`${BASE_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "What is my warranty status?",
          clientId: "CLT-003",
        }),
      }),
    ];

    const results = await Promise.all(requests);

    for (const res of results) {
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/event-stream");
    }

    // Consume all streams to verify they complete
    const texts = await Promise.all(results.map((r) => r.text()));
    for (const text of texts) {
      expect(text.length).toBeGreaterThan(0);
    }
  });

  it("handles 5 simultaneous health checks", async () => {
    const requests = Array.from({ length: 5 }, () =>
      fetch(`${BASE_URL}/api/health`)
    );

    const results = await Promise.all(requests);

    for (const res of results) {
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe("ok");
    }
  });
});
