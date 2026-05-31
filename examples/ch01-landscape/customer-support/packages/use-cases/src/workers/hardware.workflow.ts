/**
 * Hardware Worker — Mastra-style deterministic workflow.
 *
 * Steps: extract_device_info → lookup_warranty → diagnose_issue → authorize_action
 *
 */
import { randomUUID } from "crypto";
import { HardwareDiagnosisSchema } from "@customer-support/contracts";
import { isWarrantyValid, requiresPayment } from "@customer-support/entities";
import type { WorkerContext } from "../types.js";

export async function runHardwareWorkflow(ctx: WorkerContext) {
  const { clientId, message, llm, model, mcpTool, emit } = ctx;

  // Step 1: Extract device info via LLM
  const deviceInfo = await llm.generateStructured({
    model,
    schema: HardwareDiagnosisSchema.pick({ deviceSku: true, issueType: true }),
    system:
      "Extract the device SKU/model identifier and issue type from the customer message. If no specific SKU is mentioned, infer the most likely product category.",
    prompt: `Customer message: "${message}"`,
  });

  // Step 2: Lookup warranty via MCP
  const warranties = await mcpTool<Array<Record<string, unknown>>>(
    "lookup_warranty",
    { clientId, sku: deviceInfo.deviceSku }
  );

  const warranty = warranties[0] as
    | { id: number; tier: string; status: string; expiry_date: string; product_name: string }
    | undefined;

  const warrantyValid = warranty
    ? isWarrantyValid({
        id: warranty.id,
        customerId: 0,
        productId: 0,
        purchaseDate: "",
        expiryDate: warranty.expiry_date,
        tier: warranty.tier as "basic" | "extended" | "premium",
        status: warranty.status as "active" | "expired" | "claimed",
      })
    : false;

  // Step 3: Diagnose via LLM
  const diagnosis = await llm.generateStructured({
    model,
    schema: HardwareDiagnosisSchema,
    system: "You are a hardware diagnostic specialist. Determine the recommended action based on the issue and warranty status.",
    prompt: `Issue: ${deviceInfo.issueType}\nDevice: ${deviceInfo.deviceSku}\nWarranty valid: ${warrantyValid}\nWarranty tier: ${warranty?.tier ?? "none"}`,
  });

  // Step 4: Authorize action — emit widget
  const needsPayment =
    warranty &&
    requiresPayment(
      {
        id: warranty.id,
        customerId: 0,
        productId: 0,
        purchaseDate: "",
        expiryDate: warranty.expiry_date,
        tier: warranty.tier as "basic" | "extended" | "premium",
        status: warranty.status as "active" | "expired" | "claimed",
      },
      diagnosis.recommendedAction === "replace" ? "replace" : "repair"
    );

  const toolCallId = randomUUID();
  emit({ type: "TOOL_CALL_START", data: { toolCallId, toolName: "render_widget" } });
  emit({
    type: "TOOL_CALL_ARGS",
    data: {
      toolCallId,
      args: JSON.stringify({
        widget: "ReplacementShippingForm",
        props: {
          sku: diagnosis.deviceSku,
          issueType: diagnosis.issueType,
          warrantyValid: diagnosis.warrantyValid,
          warrantyTier: diagnosis.warrantyTier,
          recommendedAction: diagnosis.recommendedAction,
          estimatedCost: diagnosis.estimatedCost ?? 0,
          requiresApproval: needsPayment,
          productName: warranty?.product_name ?? diagnosis.deviceSku,
        },
      }),
    },
  });
  emit({ type: "TOOL_CALL_END", data: { toolCallId } });

  // Create claim if authorized
  if (diagnosis.recommendedAction === "replace" || diagnosis.recommendedAction === "repair") {
    const customer = await mcpTool<{ id: number } | null>("lookup_customer", { clientId });
    if (customer) {
      await mcpTool("create_claim", {
        customerId: customer.id,
        warrantyId: warranty?.id,
        type: diagnosis.recommendedAction === "replace" ? "replacement" : "repair",
        amount: diagnosis.estimatedCost ?? 0,
        reason: `${diagnosis.issueType} — ${diagnosis.recommendedAction}`,
      });
    }
  }

  // Final text response
  const msgId = randomUUID();
  emit({
    type: "TEXT_MESSAGE_START",
    data: { messageId: msgId, role: "assistant", agentName: "Hardware Specialist" },
  });
  const responseText = warrantyValid
    ? `Your ${warranty?.product_name} is covered under your ${warranty?.tier} warranty. We'll process a ${diagnosis.recommendedAction} for you.`
    : `Unfortunately, your warranty has expired. The estimated cost for a ${diagnosis.recommendedAction} is $${diagnosis.estimatedCost ?? "N/A"}.`;
  emit({ type: "TEXT_MESSAGE_CONTENT", data: { messageId: msgId, content: responseText } });
  emit({ type: "TEXT_MESSAGE_END", data: { messageId: msgId } });

  return {
    status: needsPayment ? "pending_approval" : "resolved",
    confidence: 0.9,
    actionsTaken: [`Diagnosed: ${diagnosis.issueType}`, `Action: ${diagnosis.recommendedAction}`],
    requiresHumanApproval: !!needsPayment,
  };
}
