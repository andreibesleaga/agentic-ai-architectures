"use client";

interface RefundApprovalCardProps {
  claimId: number;
  orderId: number;
  amount: number;
  reason: string;
  eligible: boolean;
  productName: string;
  customerName: string;
}

export function RefundApprovalCard(props: RefundApprovalCardProps) {
  return (
    <div className="bg-white border rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">Refund Request</h3>
        <span
          className={`text-xs px-2 py-0.5 rounded ${
            props.eligible
              ? "bg-green-100 text-green-700"
              : "bg-red-100 text-red-700"
          }`}
        >
          {props.eligible ? "Eligible" : "Not Eligible"}
        </span>
      </div>

      <div className="text-sm text-gray-600 space-y-1">
        <p><strong>Product:</strong> {props.productName}</p>
        <p><strong>Order:</strong> #{props.orderId}</p>
        <p><strong>Reason:</strong> {props.reason}</p>
      </div>

      <div className="text-center py-2">
        <p className="text-3xl font-bold text-gray-900">
          ${props.amount.toFixed(2)}
        </p>
        <p className="text-xs text-gray-500 mt-1">Pending manager approval</p>
      </div>

      <div className="bg-yellow-50 border border-yellow-200 rounded p-2 text-center">
        <p className="text-yellow-800 text-sm font-medium">
          Awaiting approval from support manager
        </p>
        <p className="text-yellow-600 text-xs mt-0.5">
          Claim #{props.claimId}
        </p>
      </div>
    </div>
  );
}
