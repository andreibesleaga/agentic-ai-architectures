/**
 * FAQ Worker — Mastra-style deterministic workflow.
 *
 * Steps: parse_query → rag_lookup → format_response
 */
import { randomUUID } from "crypto";
import { z } from "zod";
import type { WorkerContext } from "../types.js";

export async function runFaqWorkflow(ctx: WorkerContext) {
  const { clientId, message, llm, model, mcpTool, emit } = ctx;

  // Step 1: Parse query to extract what the customer wants to know
  const query = await llm.generateStructured({
    model,
    schema: z.object({
      queryType: z.enum(["warranty_status", "coverage_details", "general_info"]),
      productSku: z.string().optional(),
    }),
    system:
      "Extract the type of information the customer is looking for and any specific product mentioned.",
    prompt: `Customer message: "${message}"`,
  });

  // Step 2: RAG lookup via MCP
  const warranties = await mcpTool<
    Array<{
      product_name: string;
      tier: string;
      purchase_date: string;
      expiry_date: string;
      status: string;
      sku: string;
    }>
  >("lookup_warranty", { clientId, sku: query.productSku });

  const customer = await mcpTool<{ name: string } | null>("lookup_customer", { clientId });

  // Step 3: Format response and emit WarrantyStatusCard widget
  if (warranties.length > 0) {
    const w = warranties[0];

    const coverageDetails = await llm.generateText({
      model,
      system:
        "Summarize warranty coverage details in 1-2 sentences for a customer. Be friendly and clear.",
      prompt: `Product: ${w.product_name}\nTier: ${w.tier}\nStatus: ${w.status}\nExpiry: ${w.expiry_date}`,
    });

    const toolCallId = randomUUID();
    emit({ type: "TOOL_CALL_START", data: { toolCallId, toolName: "render_widget" } });
    emit({
      type: "TOOL_CALL_ARGS",
      data: {
        toolCallId,
        args: JSON.stringify({
          widget: "WarrantyStatusCard",
          props: {
            productName: w.product_name,
            tier: w.tier,
            purchaseDate: w.purchase_date,
            expiryDate: w.expiry_date,
            status: w.status,
            coverageDetails,
          },
        }),
      },
    });
    emit({ type: "TOOL_CALL_END", data: { toolCallId } });
  }

  // Final text response
  const msgId = randomUUID();
  emit({
    type: "TEXT_MESSAGE_START",
    data: { messageId: msgId, role: "assistant", agentName: "FAQ Specialist" },
  });
  const text =
    warranties.length > 0
      ? `Here's your warranty information, ${customer?.name ?? "customer"}. I've displayed the details above.`
      : `I couldn't find any warranty records for your account. Please contact us with your purchase receipt for assistance.`;
  emit({ type: "TEXT_MESSAGE_CONTENT", data: { messageId: msgId, content: text } });
  emit({ type: "TEXT_MESSAGE_END", data: { messageId: msgId } });

  return {
    status: "resolved" as const,
    confidence: 0.85,
    actionsTaken: [
      `Query type: ${query.queryType}`,
      `Found ${warranties.length} warranty record(s)`,
    ],
    requiresHumanApproval: false,
  };
}
