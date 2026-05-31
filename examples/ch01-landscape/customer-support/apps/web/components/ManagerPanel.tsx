"use client";

import { useState, useEffect } from "react";

interface PendingClaim {
  id: number;
  customer_name: string;
  client_id: string;
  type: string;
  amount: number;
  reason: string;
  created_at: string;
}

export function ManagerPanel() {
  const [claims, setClaims] = useState<PendingClaim[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchApprovals() {
    setLoading(true);
    try {
      const res = await fetch("/api/approvals");
      const data = await res.json();
      setClaims(data.approvals ?? []);
    } catch {
      setClaims([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchApprovals();
  }, []);

  async function handleDecision(claimId: number, approved: boolean) {
    await fetch("/api/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ claimId, approved, approvedBy: "manager" }),
    });
    fetchApprovals();
  }

  return (
    <div className="bg-white rounded-xl shadow-lg border">
      <div className="bg-gray-800 text-white px-6 py-4 flex items-center justify-between rounded-t-xl">
        <div>
          <h2 className="text-lg font-semibold">Manager Approval Dashboard</h2>
          <p className="text-gray-400 text-sm">HITL — Human-in-the-Loop</p>
        </div>
        <button
          onClick={fetchApprovals}
          className="px-3 py-1.5 bg-gray-700 rounded-lg text-sm hover:bg-gray-600 transition-colors"
        >
          Refresh
        </button>
      </div>

      <div className="p-6">
        {loading ? (
          <p className="text-gray-500 text-center py-8">Loading...</p>
        ) : claims.length === 0 ? (
          <p className="text-gray-500 text-center py-8">No pending approvals</p>
        ) : (
          <div className="space-y-4">
            {claims.map((claim) => (
              <div key={claim.id} className="border rounded-lg p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="inline-block px-2 py-0.5 bg-yellow-100 text-yellow-800 rounded text-xs font-medium mb-2">
                      {claim.type.toUpperCase()}
                    </span>
                    <p className="font-medium">
                      {claim.customer_name} ({claim.client_id})
                    </p>
                    <p className="text-gray-600 text-sm mt-1">{claim.reason}</p>
                    <p className="text-2xl font-bold text-gray-900 mt-2">
                      ${claim.amount?.toFixed(2) ?? "0.00"}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      Created: {new Date(claim.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleDecision(claim.id, true)}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition-colors"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => handleDecision(claim.id, false)}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
