/**
 * Billing Worker — Semantic Kernel JS style workflow.
 *
 * Demonstrates cross-framework interop: uses SK-style KernelFunction
 * pattern within the LangGraph supervisor.
 *
 * Steps: identify_order → validate_eligibility → calculate_refund → request_approval
 */
import { randomUUID } from "crypto";
import { RefundEligibilitySchema } from "@customer-support/contracts";
import type { WorkerContext } from "../types.js";
import { z } from "zod";

/**
 * Semantic Kernel JS style — each step is a "KernelFunction" that takes
 * typed input and returns typed output, composed into a pipeline.
 */

// KernelFunction: Identify the order from customer message
async function identifyOrder(ctx: WorkerContext): Promise<{ orderId: number }> {
  const orders = await ctx.mcpTool<Array<{ id: number; product_name: string; amount: number }>>(
    "lookup_order",
    { clientId: ctx.clientId }
  );

  if (orders.length === 0) {
    throw new Error("No orders found for this customer");
  }

  // Use LLM to match the message to a specific order
  const result = await ctx.llm.generateStructured({
    model: ctx.model,
    schema: z.object({ orderId: z.number() }),
    system: "Given a customer message and their order history, identify which order they are referring to. Return the order ID.",
    prompt: `Message: "${ctx.message}"\nOrders: ${JSON.stringify(orders)}`,
  });

  return result;
}

// KernelFunction: Validate refund eligibility
async function validateEligibility(
  ctx: WorkerContext,
  orderId: number
): Promise<{ eligible: boolean; refundAmount: number; reason: string; productName?: string }> {
  const result = await ctx.mcpTool<{
    eligible: boolean;
    refundAmount: number;
    reason: string;
    productName?: string;
  }>("check_refund_eligibility", { orderId });
  return result;
}

// KernelFunction: Request approval (always triggers HITL for billing)
async function requestApproval(
  ctx: WorkerContext,
  orderId: number,
  eligibility: { eligible: boolean; refundAmount: number; reason: string; productName?: string }
) {
  // Create a pending claim
  const customer = await ctx.mcpTool<{ id: number } | null>("lookup_customer", {
    clientId: ctx.clientId,
  });
  if (!customer) throw new Error("Customer not found");

  const claim = await ctx.mcpTool<{ id: number }>("create_claim", {
    customerId: customer.id,
    orderId,
    type: "refund",
    amount: eligibility.refundAmount,
    reason: eligibility.reason,
  });

  // Emit RefundApprovalCard widget
  const toolCallId = randomUUID();
  ctx.emit({ type: "TOOL_CALL_START", data: { toolCallId, toolName: "render_widget" } });
  ctx.emit({
    type: "TOOL_CALL_ARGS",
    data: {
      toolCallId,
      args: JSON.stringify({
        widget: "RefundApprovalCard",
        props: {
          claimId: claim.id,
          orderId,
          amount: eligibility.refundAmount,
          reason: eligibility.reason,
          eligible: eligibility.eligible,
          productName: eligibility.productName ?? "Unknown Product",
          customerName: ctx.clientId,
        },
      }),
    },
  });
  ctx.emit({ type: "TOOL_CALL_END", data: { toolCallId } });

  return claim;
}

export async function runBillingWorkflow(ctx: WorkerContext) {
  // SK Pipeline: identifyOrder → validateEligibility → requestApproval
  const { orderId } = await identifyOrder(ctx);
  const eligibility = await validateEligibility(ctx, orderId);

  await requestApproval(ctx, orderId, eligibility);

  // Final text response
  const msgId = randomUUID();
  ctx.emit({
    type: "TEXT_MESSAGE_START",
    data: { messageId: msgId, role: "assistant", agentName: "Billing Specialist" },
  });
  const text = eligibility.eligible
    ? `Your refund of $${eligibility.refundAmount.toFixed(2)} for order #${orderId} is pending manager approval.`
    : `Unfortunately, your order #${orderId} is not eligible for a refund: ${eligibility.reason}`;
  ctx.emit({ type: "TEXT_MESSAGE_CONTENT", data: { messageId: msgId, content: text } });
  ctx.emit({ type: "TEXT_MESSAGE_END", data: { messageId: msgId } });

  return {
    status: "pending_approval" as const,
    confidence: 0.95,
    actionsTaken: [
      `Identified order #${orderId}`,
      `Eligibility: ${eligibility.eligible ? "Yes" : "No"}`,
      "Pending manager approval",
    ],
    requiresHumanApproval: true,
  };
}
