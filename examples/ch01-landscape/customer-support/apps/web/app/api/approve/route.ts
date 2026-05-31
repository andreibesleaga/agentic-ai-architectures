/**
 * POST /api/approve — HITL approval endpoint.
 * Manager approves or rejects a pending claim.
 */
import { NextRequest, NextResponse } from "next/server";
import { callMcpTool } from "@customer-support/adapters";

export async function POST(req: NextRequest) {
  // Basic CSRF: reject requests without JSON content-type (browser forms send form-encoded)
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { claimId, approved, approvedBy } = body;

  // Input validation
  if (typeof claimId !== "number" || !Number.isInteger(claimId) || claimId < 1) {
    return NextResponse.json({ error: "claimId must be a positive integer" }, { status: 400 });
  }
  if (typeof approved !== "boolean") {
    return NextResponse.json({ error: "approved must be a boolean" }, { status: 400 });
  }
  if (approvedBy !== undefined && typeof approvedBy !== "string") {
    return NextResponse.json({ error: "approvedBy must be a string" }, { status: 400 });
  }

  try {
    const status = approved ? "approved" : "rejected";
    const claim = await callMcpTool("update_claim_status", {
      claimId,
      status,
      approvedBy: typeof approvedBy === "string" ? approvedBy : "manager",
    });

    return NextResponse.json({ success: true, claim });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to update claim status" },
      { status: 500 }
    );
  }
}
