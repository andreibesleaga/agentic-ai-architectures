import { describe, it, expect } from "vitest";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

describe("E2E: Health Check", () => {
  it("returns healthy status", async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("customer-support");
  });

  it("returns a valid ISO timestamp", async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    const body = await res.json();
    const date = new Date(body.timestamp);
    expect(date.toISOString()).toBe(body.timestamp);
    // Timestamp should be recent (within last 60 seconds)
    expect(Date.now() - date.getTime()).toBeLessThan(60_000);
  });

  it("returns JSON content-type", async () => {
    const res = await fetch(`${BASE_URL}/api/health`);
    expect(res.headers.get("content-type")).toContain("application/json");
  });
});
