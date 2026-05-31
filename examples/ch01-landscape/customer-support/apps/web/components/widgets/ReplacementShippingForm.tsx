"use client";

import { useState } from "react";

interface ReplacementShippingFormProps {
  sku: string;
  productName: string;
  issueType: string;
  warrantyValid: boolean;
  warrantyTier?: string;
  recommendedAction: string;
  estimatedCost: number;
  requiresApproval: boolean;
}

export function ReplacementShippingForm(props: ReplacementShippingFormProps) {
  const [address, setAddress] = useState({ street: "", city: "", zip: "" });
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
  }

  if (submitted) {
    return (
      <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
        <p className="text-green-800 font-medium">Replacement request submitted!</p>
        <p className="text-green-600 text-sm mt-1">
          Your {props.productName} replacement will be shipped to the provided address.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">Replacement Request</h3>
        {props.warrantyValid ? (
          <span className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded">
            Warranty Active ({props.warrantyTier})
          </span>
        ) : (
          <span className="text-xs px-2 py-0.5 bg-red-100 text-red-700 rounded">
            Warranty Expired
          </span>
        )}
      </div>

      <div className="text-sm text-gray-600 space-y-1">
        <p><strong>Product:</strong> {props.productName} ({props.sku})</p>
        <p><strong>Issue:</strong> {props.issueType}</p>
        <p><strong>Action:</strong> {props.recommendedAction}</p>
        {props.estimatedCost > 0 && (
          <p><strong>Cost:</strong> ${props.estimatedCost.toFixed(2)}</p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-2">
        <input
          type="text"
          placeholder="Street address"
          value={address.street}
          onChange={(e) => setAddress((a) => ({ ...a, street: e.target.value }))}
          className="w-full px-3 py-1.5 border rounded text-sm"
          required
        />
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="City"
            value={address.city}
            onChange={(e) => setAddress((a) => ({ ...a, city: e.target.value }))}
            className="flex-1 px-3 py-1.5 border rounded text-sm"
            required
          />
          <input
            type="text"
            placeholder="ZIP"
            value={address.zip}
            onChange={(e) => setAddress((a) => ({ ...a, zip: e.target.value }))}
            className="w-24 px-3 py-1.5 border rounded text-sm"
            required
          />
        </div>
        <button
          type="submit"
          className="w-full py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          {props.requiresApproval ? "Submit for Approval" : "Confirm Replacement"}
        </button>
      </form>
    </div>
  );
}
