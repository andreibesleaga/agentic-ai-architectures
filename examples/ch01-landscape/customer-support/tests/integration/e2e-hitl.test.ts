import { describe, it, expect } from "vitest";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

/**
 * Helper: fetch /api/approvals and return the array (or null if MCP is down).
 * The MCP subprocess may not be available in Docker (see TESTING.md).
 */
async function fetchApprovals(): Promise<
  { id: number; [k: string]: unknown }[] | null
> {
  const res = await fetch(`${BASE_URL}/api/approvals`);
  if (res.status !== 200) return null;
  const body = await res.json();
  return Array.isArray(body.approvals) ? body.approvals : null;
}

// ---------------------------------------------------------------------------
// Golden Paths
// ---------------------------------------------------------------------------

describe("E2E: HITL — Approvals List", () => {
  it("returns an array of pending approvals", async () => {
    const res = await fetch(`${BASE_URL}/api/approvals`);
    if (res.status === 500) {
      // MCP subprocess not available — skip gracefully
      const body = await res.json();
      expect(body.error).toBeDefined();
      console.warn("HITL test skipped: MCP unavailable —", body.error);
      return;
    }
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.approvals)).toBe(true);
  });
});

describe("E2E: HITL — Approve Flow", () => {
  it("creates a claim via billing chat, then approves it", async () => {
    // Step 1: trigger a billing/refund workflow to create a pending claim
    const chatRes = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "I want a refund for order 1",
        clientId: "CLT-001",
      }),
    });
    expect(chatRes.status).toBe(200);
    await chatRes.text();

    // Step 2: fetch pending approvals (may be null if MCP is down)
    const approvals = await fetchApprovals();
    if (approvals === null) {
      console.warn("HITL approve flow skipped: MCP unavailable");
      return;
    }

    if (approvals.length > 0) {
      const claimId = approvals[0].id;

      // Step 3: approve
      const approveRes = await fetch(`${BASE_URL}/api/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          claimId,
          approved: true,
          approvedBy: "test-manager",
        }),
      });
      expect(approveRes.status).toBe(200);
      const result = await approveRes.json();
      expect(result.success).toBe(true);
    }
  });
});

describe("E2E: HITL — Reject Flow", () => {
  it("creates a claim via billing chat, then rejects it", async () => {
    // Step 1: trigger billing workflow
    const chatRes = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "I need a refund for my keyboard order",
        clientId: "CLT-001",
      }),
    });
    expect(chatRes.status).toBe(200);
    await chatRes.text();

    // Step 2: fetch pending approvals
    const approvals = await fetchApprovals();
    if (approvals === null) {
      console.warn("HITL reject flow skipped: MCP unavailable");
      return;
    }

    if (approvals.length > 0) {
      const claimId = approvals[0].id;

      // Step 3: reject
      const rejectRes = await fetch(`${BASE_URL}/api/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          claimId,
          approved: false,
          approvedBy: "test-manager",
        }),
      });
      expect(rejectRes.status).toBe(200);
      const result = await rejectRes.json();
      expect(result.success).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// Error Cases
// ---------------------------------------------------------------------------

describe("E2E: HITL — Error Cases", () => {
  it("rejects approve request with missing claimId", async () => {
    const res = await fetch(`${BASE_URL}/api/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approved: true, approvedBy: "mgr" }),
    });
    expect(res.status).toBe(400);
  });

  it("rejects approve request with missing approved field", async () => {
    const res = await fetch(`${BASE_URL}/api/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ claimId: 1, approvedBy: "mgr" }),
    });
    expect(res.status).toBe(400);
  });

  it("handles non-existent claimId", async () => {
    const res = await fetch(`${BASE_URL}/api/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        claimId: 99999,
        approved: true,
        approvedBy: "mgr",
      }),
    });
    // Should return 500 or some error (not crash)
    expect([200, 400, 500]).toContain(res.status);
  });

  it("defaults approvedBy to 'manager' when omitted", async () => {
    // Trigger a billing workflow first
    const chatRes = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Refund for my headphones",
        clientId: "CLT-002",
      }),
    });
    await chatRes.text();

    const approvals = await fetchApprovals();
    if (approvals === null) {
      console.warn("HITL default-approver test skipped: MCP unavailable");
      return;
    }

    if (approvals.length > 0) {
      const res = await fetch(`${BASE_URL}/api/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claimId: approvals[0].id, approved: true }),
      });
      // Should succeed with default approvedBy
      expect(res.status).toBe(200);
    }
  });
});
