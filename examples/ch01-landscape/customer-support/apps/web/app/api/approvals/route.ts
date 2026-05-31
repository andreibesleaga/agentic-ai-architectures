/**
 * GET /api/approvals — List pending claims awaiting manager approval.
 */
import { NextResponse } from "next/server";
import { callMcpTool } from "@customer-support/adapters";

export async function GET() {
  try {
    const approvals = await callMcpTool("get_pending_approvals", {});
    return NextResponse.json({ approvals });
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch pending approvals" },
      { status: 500 }
    );
  }
}
