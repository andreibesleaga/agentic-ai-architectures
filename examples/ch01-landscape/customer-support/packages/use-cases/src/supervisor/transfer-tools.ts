// Illustrative reference module: shows the supervisor handoff-tools pattern; not wired into the default Next.js runtime (the app's supervisor routes via inline triage). Kept for the book's teaching value.
/**
 * Transfer tools — the supervisor uses these to route to domain workers.
 * Each tool represents a handoff to a specialized subordinate.
 */
import { tool } from "@langchain/core/tools";
import { z } from "zod";

export const transferToHardware = tool(
  async ({ summary }) => {
    return `Transferring to Hardware specialist. Context: ${summary}`;
  },
  {
    name: "transferToHardware",
    description:
      "Transfer the conversation to the Hardware specialist for device issues, screen damage, hardware failures, or replacement requests.",
    schema: z.object({
      summary: z
        .string()
        .describe("Brief summary of the hardware issue to pass to the specialist"),
    }),
  }
);

export const transferToBilling = tool(
  async ({ summary }) => {
    return `Transferring to Billing specialist. Context: ${summary}`;
  },
  {
    name: "transferToBilling",
    description:
      "Transfer the conversation to the Billing specialist for refund requests, payment issues, or order disputes.",
    schema: z.object({
      summary: z
        .string()
        .describe("Brief summary of the billing issue to pass to the specialist"),
    }),
  }
);

export const transferToScheduling = tool(
  async ({ summary }) => {
    return `Transferring to Scheduling specialist. Context: ${summary}`;
  },
  {
    name: "transferToScheduling",
    description:
      "Transfer the conversation to the Scheduling specialist for technician visit requests or on-site repair appointments.",
    schema: z.object({
      summary: z
        .string()
        .describe("Brief summary of the scheduling request to pass to the specialist"),
    }),
  }
);

export const transferToFAQ = tool(
  async ({ summary }) => {
    return `Transferring to FAQ specialist. Context: ${summary}`;
  },
  {
    name: "transferToFAQ",
    description:
      "Transfer the conversation to the FAQ specialist for warranty status inquiries, coverage questions, or general product information.",
    schema: z.object({
      summary: z
        .string()
        .describe("Brief summary of the question to pass to the specialist"),
    }),
  }
);

export const transferTools = [
  transferToHardware,
  transferToBilling,
  transferToScheduling,
  transferToFAQ,
];
