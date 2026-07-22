/**
 * Warranty entity — pure business rules, no external dependencies.
 */

export interface WarrantyRecord {
  id: number;
  customerId: number;
  productId: number;
  purchaseDate: string;
  expiryDate: string;
  tier: "basic" | "extended" | "premium";
  status: "active" | "expired" | "claimed";
}

export function isWarrantyValid(
  warranty: WarrantyRecord,
  now: Date = new Date()
): boolean {
  if (warranty.status !== "active") return false;
  const expiry = new Date(warranty.expiryDate);
  return expiry > now;
}

export function getWarrantyCoverage(tier: string): string {
  switch (tier) {
    case "premium":
      return "Full coverage: parts, labor, accidental damage, and shipping";
    case "extended":
      return "Parts and labor coverage, excluding accidental damage";
    case "basic":
      return "Manufacturing defects only, parts replacement";
    default:
      return "No coverage information available";
  }
}

export function requiresPayment(
  warranty: WarrantyRecord,
  actionType: "replace" | "repair"
): boolean {
  if (!isWarrantyValid(warranty)) return true;
  if (warranty.tier === "premium") return false;
  if (warranty.tier === "extended" && actionType === "repair") return false;
  if (warranty.tier === "basic" && actionType === "replace") return true;
  return false;
}
