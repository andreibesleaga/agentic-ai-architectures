import { describe, it, expect } from "vitest";
import {
  isWarrantyValid,
  getWarrantyCoverage,
  requiresPayment,
  canTransition,
  requiresHumanApproval,
  isValidTimeSlot,
  isDateInFuture,
  getAvailableSlots,
  isValidClientId,
} from "@customer-support/entities";

// Pinned "current time" so the clock-dependent entity helpers stay
// deterministic regardless of when the suite runs.
const NOW = new Date("2026-07-01T00:00:00.000Z");

describe("Warranty Entity", () => {
  const activeWarranty = {
    id: 1,
    customerId: 1,
    productId: 1,
    purchaseDate: "2025-01-01",
    expiryDate: "2028-01-01",
    tier: "premium" as const,
    status: "active" as const,
  };

  const expiredWarranty = {
    ...activeWarranty,
    expiryDate: "2024-01-01",
    status: "expired" as const,
  };

  it("validates active warranty", () => {
    expect(isWarrantyValid(activeWarranty, NOW)).toBe(true);
  });

  it("rejects expired warranty", () => {
    expect(isWarrantyValid(expiredWarranty, NOW)).toBe(false);
  });

  it("rejects warranty with non-active status", () => {
    expect(isWarrantyValid({ ...activeWarranty, status: "claimed" }, NOW)).toBe(false);
  });

  it("returns correct coverage text", () => {
    expect(getWarrantyCoverage("premium")).toContain("Full coverage");
    expect(getWarrantyCoverage("extended")).toContain("Parts and labor");
    expect(getWarrantyCoverage("basic")).toContain("Manufacturing defects");
    expect(getWarrantyCoverage("unknown")).toContain("No coverage");
  });

  it("determines payment requirement correctly", () => {
    expect(requiresPayment(activeWarranty, "replace")).toBe(false); // premium
    expect(requiresPayment(expiredWarranty, "replace")).toBe(true); // expired
    expect(
      requiresPayment({ ...activeWarranty, tier: "basic" }, "replace")
    ).toBe(true); // basic + replace
  });
});

describe("Claim Entity", () => {
  it("allows valid state transitions", () => {
    expect(canTransition("pending", "approved")).toBe(true);
    expect(canTransition("pending", "rejected")).toBe(true);
    expect(canTransition("approved", "completed")).toBe(true);
  });

  it("rejects invalid state transitions", () => {
    expect(canTransition("rejected", "approved")).toBe(false);
    expect(canTransition("completed", "pending")).toBe(false);
    expect(canTransition("approved", "pending")).toBe(false);
  });

  it("determines human approval requirement", () => {
    expect(requiresHumanApproval({ type: "refund" })).toBe(true);
    expect(requiresHumanApproval({ type: "replacement", amount: 100 })).toBe(true);
    expect(requiresHumanApproval({ type: "replacement", amount: 0 })).toBe(false);
    expect(requiresHumanApproval({ type: "repair" })).toBe(false);
  });
});

describe("Appointment Entity", () => {
  it("validates time slots", () => {
    expect(isValidTimeSlot("09:00-11:00")).toBe(true);
    expect(isValidTimeSlot("11:00-13:00")).toBe(true);
    expect(isValidTimeSlot("25:00-27:00")).toBe(false);
  });

  it("checks future dates", () => {
    expect(isDateInFuture("2030-01-01", NOW)).toBe(true);
    expect(isDateInFuture("2020-01-01", NOW)).toBe(false);
  });

  it("filters booked slots", () => {
    const booked = ["09:00-11:00"];
    const available = getAvailableSlots(booked, "2030-01-01", NOW);
    expect(available).not.toContain("09:00-11:00");
    expect(available).toContain("11:00-13:00");
  });

  it("returns empty for past dates", () => {
    expect(getAvailableSlots([], "2020-01-01", NOW)).toEqual([]);
  });
});

describe("Customer Entity", () => {
  it("validates client IDs", () => {
    expect(isValidClientId("CLT-001")).toBe(true);
    expect(isValidClientId("ab")).toBe(false); // too short
    expect(isValidClientId("a".repeat(65))).toBe(false); // too long
  });
});
