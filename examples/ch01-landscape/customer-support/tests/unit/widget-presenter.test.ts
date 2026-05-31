import { describe, it, expect } from "vitest";
import {
  mapToReplacementForm,
  mapToRefundCard,
  mapToAppointmentScheduler,
  mapToWarrantyCard,
} from "@customer-support/adapters";

describe("Widget Presenter", () => {
  it("maps hardware diagnosis to ReplacementShippingForm", () => {
    const result = mapToReplacementForm({
      deviceSku: "LAP-PRO-15",
      issueType: "cracked screen",
      warrantyValid: true,
      warrantyTier: "premium",
      recommendedAction: "replace",
      estimatedCost: 0,
    });
    expect(result.widget).toBe("ReplacementShippingForm");
    expect(result.props.sku).toBe("LAP-PRO-15");
  });

  it("maps refund eligibility to RefundApprovalCard", () => {
    const result = mapToRefundCard({
      orderId: 1,
      eligible: true,
      refundAmount: 1299.99,
      reason: "Eligible for full refund",
    });
    expect(result.widget).toBe("RefundApprovalCard");
    expect(result.props.amount).toBe(1299.99);
  });

  it("maps appointment proposal to AppointmentScheduler", () => {
    const result = mapToAppointmentScheduler({
      availableSlots: [{ date: "2030-01-01", timeSlot: "09:00-11:00" }],
      issueDescription: "Screen repair",
    });
    expect(result.widget).toBe("AppointmentScheduler");
    expect(result.props.availableSlots).toHaveLength(1);
  });

  it("maps warranty status to WarrantyStatusCard", () => {
    const result = mapToWarrantyCard({
      productName: "ProBook Laptop 15\"",
      tier: "premium",
      purchaseDate: "2025-01-15",
      expiryDate: "2027-01-15",
      status: "active",
      coverageDetails: "Full coverage",
    });
    expect(result.widget).toBe("WarrantyStatusCard");
    expect(result.props.productName).toBe("ProBook Laptop 15\"");
  });
});
