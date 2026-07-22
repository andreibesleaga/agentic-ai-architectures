'use client';
import { useState } from 'react';
import { VendorRiskState } from '@/lib/types';

function riskColor(score: number): string {
  if (score >= 70) return 'text-red-600';
  if (score >= 40) return 'text-yellow-500';
  return 'text-green-600';
}

export default function EVRADashboard() {
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<VendorRiskState | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAudit = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vendorUrl: url }),
      });
      const data = (await res.json()) as VendorRiskState & { threadId?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? `Server error: ${res.status}`);
      setThreadId(data.threadId ?? null);
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Audit failed. Check your API keys.');
    } finally {
      setLoading(false);
    }
  };

  const submitApproval = async (approved: boolean) => {
    if (!result || !threadId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threadId, approved }),
      });
      const data = (await res.json()) as VendorRiskState & { error?: string };
      if (!res.ok) throw new Error(data.error ?? `Server error: ${res.status}`);
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approval submission failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="p-12 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-1">Enterprise Vendor Risk Auditor</h1>
      <p className="text-gray-500 text-sm mb-8">
        EVRA — Powered by LangGraph.js + Vercel AI SDK
      </p>

      {/* Input */}
      <div className="flex gap-4 mb-6">
        <input
          className="flex-1 p-3 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="https://vendor-website.com"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={loading}
        />
        <button
          onClick={runAudit}
          disabled={loading || !url}
          className="bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold disabled:opacity-50 hover:bg-blue-700 transition-colors"
        >
          {loading ? 'Auditing...' : 'Run Audit'}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg mb-6 text-sm">
          {error}
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="bg-white p-6 rounded-xl border shadow-lg space-y-6">
          {/* Risk Score */}
          <div>
            <div className={`text-5xl font-bold mb-1 ${riskColor(result.riskScore)}`}>
              {result.riskScore}/100
            </div>
            <div className="text-sm text-gray-500">
              Vendor:{' '}
              <span className="font-medium text-gray-800">
                {result.vendorName || url}
              </span>
            </div>
          </div>

          {/* Compliance Gaps */}
          {result.complianceGaps.length > 0 && (
            <div>
              <h2 className="text-lg font-semibold mb-2">Compliance Gaps</h2>
              <ul className="list-disc pl-6 space-y-1 text-gray-700">
                {result.complianceGaps.map((gap: string, i: number) => (
                  <li key={i}>{gap}</li>
                ))}
              </ul>
            </div>
          )}

          {/* HITL: CISO Approval Panel */}
          {result.status === 'awaiting_approval' && (
            <div className="border-t pt-6">
              <h2 className="text-lg font-semibold mb-1">CISO Approval Required</h2>
              <p className="text-gray-600 text-sm mb-4">
                The automated audit is complete. Review the risk score and compliance gaps above,
                then approve or reject this vendor.
              </p>
              <div className="flex gap-4">
                <button
                  onClick={() => submitApproval(true)}
                  disabled={loading}
                  className="flex-1 bg-green-600 text-white py-3 rounded-lg font-semibold disabled:opacity-50 hover:bg-green-700 transition-colors"
                >
                  {loading ? 'Processing...' : 'Approve Vendor'}
                </button>
                <button
                  onClick={() => submitApproval(false)}
                  disabled={loading}
                  className="flex-1 bg-red-600 text-white py-3 rounded-lg font-semibold disabled:opacity-50 hover:bg-red-700 transition-colors"
                >
                  {loading ? 'Processing...' : 'Reject Vendor'}
                </button>
              </div>
            </div>
          )}

          {/* Final: Approved */}
          {result.status === 'complete' && (
            <div className="border-t pt-4 flex items-center gap-2 text-green-700 font-semibold">
              <span>✓</span>
              <span>Vendor approved. Final risk report generated.</span>
            </div>
          )}

          {/* Final: Rejected */}
          {result.status === 'rejected' && (
            <div className="border-t pt-4 flex items-center gap-2 text-red-700 font-semibold">
              <span>✗</span>
              <span>Vendor rejected and flagged for manual security review.</span>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
