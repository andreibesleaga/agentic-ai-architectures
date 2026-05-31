"use client";

interface WarrantyStatusCardProps {
  productName: string;
  tier: string;
  purchaseDate: string;
  expiryDate: string;
  status: string;
  coverageDetails: string;
}

const TIER_COLORS: Record<string, string> = {
  premium: "bg-purple-100 text-purple-800",
  extended: "bg-blue-100 text-blue-800",
  basic: "bg-gray-100 text-gray-800",
};

export function WarrantyStatusCard(props: WarrantyStatusCardProps) {
  const tierColor = TIER_COLORS[props.tier] ?? TIER_COLORS.basic;
  const isActive = props.status === "active";

  return (
    <div className="bg-white border rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">Warranty Status</h3>
        <div className="flex gap-2">
          <span className={`text-xs px-2 py-0.5 rounded font-medium ${tierColor}`}>
            {props.tier.toUpperCase()}
          </span>
          <span
            className={`text-xs px-2 py-0.5 rounded font-medium ${
              isActive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
            }`}
          >
            {props.status.toUpperCase()}
          </span>
        </div>
      </div>

      <div className="text-sm text-gray-600 space-y-1">
        <p><strong>Product:</strong> {props.productName}</p>
        <p><strong>Purchased:</strong> {props.purchaseDate}</p>
        <p><strong>Expires:</strong> {props.expiryDate}</p>
      </div>

      <div className="bg-gray-50 rounded p-3">
        <p className="text-sm text-gray-700">{props.coverageDetails}</p>
      </div>
    </div>
  );
}
