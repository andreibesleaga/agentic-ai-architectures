// Illustrative reference module: part of the reference clean-architecture adapter layer; not wired into the default Next.js runtime (the app routes use a thinner inline path). Kept for the book's teaching value.
/**
 * Widget Presenter — maps domain tool calls to CopilotKit widget rendering events.
 */
import type { HardwareDiagnosis } from "@customer-support/contracts";
import type { RefundEligibility } from "@customer-support/contracts";
import type { AppointmentProposal } from "@customer-support/contracts";
import type { WarrantyStatus } from "@customer-support/contracts";

export type WidgetType =
  | "ReplacementShippingForm"
  | "RefundApprovalCard"
  | "AppointmentScheduler"
  | "WarrantyStatusCard";

export interface WidgetEvent {
  widget: WidgetType;
  props: Record<string, unknown>;
}

export function mapToReplacementForm(diagnosis: HardwareDiagnosis): WidgetEvent {
  return {
    widget: "ReplacementShippingForm",
    props: {
      sku: diagnosis.deviceSku,
      issueType: diagnosis.issueType,
      warrantyTier: diagnosis.warrantyTier,
      estimatedCost: diagnosis.estimatedCost ?? 0,
    },
  };
}

export function mapToRefundCard(eligibility: RefundEligibility): WidgetEvent {
  return {
    widget: "RefundApprovalCard",
    props: {
      orderId: eligibility.orderId,
      amount: eligibility.refundAmount,
      reason: eligibility.reason,
      eligible: eligibility.eligible,
    },
  };
}

export function mapToAppointmentScheduler(proposal: AppointmentProposal): WidgetEvent {
  return {
    widget: "AppointmentScheduler",
    props: {
      availableSlots: proposal.availableSlots,
      issueDescription: proposal.issueDescription,
    },
  };
}

export function mapToWarrantyCard(status: WarrantyStatus): WidgetEvent {
  return {
    widget: "WarrantyStatusCard",
    props: { ...status },
  };
}
