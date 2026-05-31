import { describe, it, expect } from "vitest";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

/** Helper: POST to /api/chat and return the raw SSE text + parsed events */
async function chatRequest(message: string, clientId: string) {
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, clientId }),
  });
  const text = await res.text();
  const events = text
    .split("\n\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => {
      try {
        return JSON.parse(line.replace("data: ", ""));
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  return { res, text, events };
}

// ---------------------------------------------------------------------------
// Golden Paths — 4 Domains
// ---------------------------------------------------------------------------

describe("E2E: Chat — Hardware Domain", () => {
  it("streams SSE for a hardware warranty query (active warranty)", async () => {
    const { res, text, events } = await chatRequest(
      "My laptop screen is cracked, serial LAP-PRO-15",
      "CLT-001"
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(events.length).toBeGreaterThan(0);

    const types = events.map((e: any) => e.type);
    expect(
      types.some((t: string) => t === "AGENT_STATE_MESSAGE" || t === "RUN_STARTED")
    ).toBe(true);

    // Should contain text message events
    expect(text.length).toBeGreaterThan(50);
  });

  it("handles a hardware query with expired warranty", async () => {
    // CLT-005 has expired basic warranty on SmartPhone Pro
    const { res, events } = await chatRequest(
      "My phone screen is broken",
      "CLT-005"
    );
    expect(res.status).toBe(200);
    expect(events.length).toBeGreaterThan(0);
  });
});

describe("E2E: Chat — Billing Domain", () => {
  it("streams SSE for a refund request", async () => {
    const { res, text, events } = await chatRequest(
      "I want a refund for my last order",
      "CLT-001"
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(events.length).toBeGreaterThan(0);
    expect(text.length).toBeGreaterThan(50);
  });

  it("handles a returned-order refund request", async () => {
    // CLT-002 has order #16 with status=returned
    const { res, events } = await chatRequest(
      "I want a refund for my returned phone case",
      "CLT-002"
    );
    expect(res.status).toBe(200);
    expect(events.length).toBeGreaterThan(0);
  });
});

describe("E2E: Chat — Scheduling Domain", () => {
  it("streams SSE for a technician scheduling request", async () => {
    const { res, text, events } = await chatRequest(
      "I need a technician to fix my tablet",
      "CLT-003"
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(events.length).toBeGreaterThan(0);
    expect(text.length).toBeGreaterThan(50);
  });

  it("handles another scheduling request", async () => {
    const { res, events } = await chatRequest(
      "Can someone come fix my laptop tomorrow?",
      "CLT-001"
    );
    expect(res.status).toBe(200);
    expect(events.length).toBeGreaterThan(0);
  });
});

describe("E2E: Chat — FAQ Domain", () => {
  it("streams SSE for a warranty status query", async () => {
    // CLT-001 has 2 active warranties
    const { res, text, events } = await chatRequest(
      "What is my warranty status?",
      "CLT-001"
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(events.length).toBeGreaterThan(0);
    expect(text.length).toBeGreaterThan(50);
  });

  it("handles an expired warranty inquiry", async () => {
    // CLT-003 has an expired basic warranty on ProTab 12"
    const { res, events } = await chatRequest(
      "Is my ProTab still under warranty?",
      "CLT-003"
    );
    expect(res.status).toBe(200);
    expect(events.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Input Validation
// ---------------------------------------------------------------------------

describe("E2E: Chat — Input Validation", () => {
  it("rejects request without clientId", async () => {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "hello" }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects request without message", async () => {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId: "CLT-001" }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects empty message", async () => {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "", clientId: "CLT-001" }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects empty clientId", async () => {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "help", clientId: "" }),
    });
    expect(res.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// Edge Cases
// ---------------------------------------------------------------------------

describe("E2E: Chat — Edge Cases", () => {
  it("handles unknown clientId gracefully (no crash)", async () => {
    const { res } = await chatRequest("What is my warranty?", "CLT-999");
    // Should still return 200 (streams), not crash
    expect(res.status).toBe(200);
  });

  it("handles ambiguous message", async () => {
    const { res, events } = await chatRequest("I have a problem", "CLT-001");
    expect(res.status).toBe(200);
    // Should still triage somewhere
    expect(events.length).toBeGreaterThan(0);
  });

  it("handles message with special characters", async () => {
    const { res } = await chatRequest(
      '<script>alert("xss")</script> SELECT * FROM customers;',
      "CLT-001"
    );
    expect(res.status).toBe(200);
  });

  it("handles a very long message without timeout", async () => {
    const longMessage = "My laptop is broken. ".repeat(100);
    const { res } = await chatRequest(longMessage, "CLT-001");
    expect(res.status).toBe(200);
  });
});
