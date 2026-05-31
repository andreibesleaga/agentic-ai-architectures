#!/usr/bin/env node
/**
 * MCP Server — exposes SQLite database tools to agents.
 * Runs over stdio transport for local dev.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { getDb, initDb } from "../database/client.js";

const server = new McpServer({
  name: "customer-support-db",
  version: "1.0.0",
});

// Initialize database on startup
initDb();

// --- Tool: lookup_customer ---
server.tool(
  "lookup_customer",
  "Look up a customer by their client ID",
  { clientId: z.string().describe("The customer's client_id token") },
  async ({ clientId }) => {
    const row = getDb()
      .prepare("SELECT * FROM customers WHERE client_id = ?")
      .get(clientId);
    return {
      content: [{ type: "text" as const, text: JSON.stringify(row ?? null) }],
    };
  }
);

// --- Tool: lookup_warranty ---
server.tool(
  "lookup_warranty",
  "Look up warranty records for a customer, optionally filtered by product SKU",
  {
    clientId: z.string().describe("The customer's client_id"),
    sku: z.string().optional().describe("Optional product SKU to filter by"),
  },
  async ({ clientId, sku }) => {
    let sql = `
      SELECT w.*, p.sku, p.name as product_name, p.category
      FROM warranties w
      JOIN customers c ON w.customer_id = c.id
      JOIN products p ON w.product_id = p.id
      WHERE c.client_id = ?
    `;
    const params: unknown[] = [clientId];
    if (sku) {
      sql += " AND p.sku = ?";
      params.push(sku);
    }
    const rows = getDb().prepare(sql).all(...params);
    return {
      content: [{ type: "text" as const, text: JSON.stringify(rows) }],
    };
  }
);

// --- Tool: lookup_order ---
server.tool(
  "lookup_order",
  "Look up orders for a customer, optionally by order ID",
  {
    clientId: z.string().describe("The customer's client_id"),
    orderId: z.number().optional().describe("Optional specific order ID"),
  },
  async ({ clientId, orderId }) => {
    let sql = `
      SELECT o.*, p.sku, p.name as product_name
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      JOIN products p ON o.product_id = p.id
      WHERE c.client_id = ?
    `;
    const params: unknown[] = [clientId];
    if (orderId) {
      sql += " AND o.id = ?";
      params.push(orderId);
    }
    const rows = getDb().prepare(sql).all(...params);
    return {
      content: [{ type: "text" as const, text: JSON.stringify(rows) }],
    };
  }
);

// --- Tool: check_refund_eligibility ---
server.tool(
  "check_refund_eligibility",
  "Check if an order is eligible for a refund and calculate the amount",
  { orderId: z.number().describe("The order ID to check") },
  async ({ orderId }) => {
    const order = getDb()
      .prepare(
        `SELECT o.*, p.name as product_name FROM orders o
         JOIN products p ON o.product_id = p.id WHERE o.id = ?`
      )
      .get(orderId) as Record<string, unknown> | undefined;

    if (!order) {
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ eligible: false, reason: "Order not found" }),
          },
        ],
      };
    }

    const eligible = order.status === "delivered";
    const refundAmount = eligible ? (order.amount as number) : 0;
    const reason = eligible
      ? "Order delivered — eligible for full refund"
      : `Order status '${order.status}' — not eligible`;

    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({
            orderId,
            eligible,
            refundAmount,
            reason,
            productName: order.product_name,
          }),
        },
      ],
    };
  }
);

// --- Tool: create_claim ---
server.tool(
  "create_claim",
  "Create a new claim (replacement, refund, or repair)",
  {
    customerId: z.number().describe("Customer ID"),
    warrantyId: z.number().optional().describe("Warranty ID if applicable"),
    orderId: z.number().optional().describe("Order ID if applicable"),
    type: z.enum(["replacement", "refund", "repair"]).describe("Claim type"),
    amount: z.number().optional().describe("Claim amount if applicable"),
    reason: z.string().optional().describe("Reason for the claim"),
  },
  async ({ customerId, warrantyId, orderId, type, amount, reason }) => {
    const result = getDb()
      .prepare(
        `INSERT INTO claims (customer_id, warranty_id, order_id, type, amount, reason)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(customerId, warrantyId ?? null, orderId ?? null, type, amount ?? null, reason ?? null);

    const claim = getDb()
      .prepare("SELECT * FROM claims WHERE id = ?")
      .get(result.lastInsertRowid);
    return {
      content: [{ type: "text" as const, text: JSON.stringify(claim) }],
    };
  }
);

// --- Tool: update_claim_status ---
server.tool(
  "update_claim_status",
  "Update the status of an existing claim (approve, reject, complete)",
  {
    claimId: z.number().describe("Claim ID"),
    status: z
      .enum(["pending", "approved", "rejected", "completed"])
      .describe("New status"),
    approvedBy: z.string().optional().describe("Who approved/rejected"),
  },
  async ({ claimId, status, approvedBy }) => {
    const resolvedAt =
      status === "completed" || status === "rejected"
        ? new Date().toISOString()
        : null;
    getDb()
      .prepare(
        `UPDATE claims SET status = ?, approved_by = ?, resolved_at = ? WHERE id = ?`
      )
      .run(status, approvedBy ?? null, resolvedAt, claimId);

    const claim = getDb()
      .prepare("SELECT * FROM claims WHERE id = ?")
      .get(claimId);
    return {
      content: [{ type: "text" as const, text: JSON.stringify(claim) }],
    };
  }
);

// --- Tool: get_available_slots ---
server.tool(
  "get_available_slots",
  "Get available appointment time slots for a given date",
  { date: z.string().describe("Date in YYYY-MM-DD format") },
  async ({ date }) => {
    const booked = getDb()
      .prepare(
        "SELECT time_slot FROM appointments WHERE scheduled_date = ? AND status = 'scheduled'"
      )
      .all(date) as Array<{ time_slot: string }>;

    const bookedSlots = booked.map((r) => r.time_slot);
    const allSlots = ["09:00-11:00", "11:00-13:00", "14:00-16:00", "16:00-18:00"];
    const available = allSlots.filter((s) => !bookedSlots.includes(s));

    return {
      content: [
        {
          type: "text" as const,
          text: JSON.stringify({ date, availableSlots: available }),
        },
      ],
    };
  }
);

// --- Tool: book_appointment ---
server.tool(
  "book_appointment",
  "Book a technician appointment for a customer",
  {
    customerId: z.number().describe("Customer ID"),
    productId: z.number().describe("Product ID"),
    issueDescription: z.string().describe("Description of the issue"),
    date: z.string().describe("Date in YYYY-MM-DD format"),
    timeSlot: z.string().describe("Time slot (e.g. '09:00-11:00')"),
  },
  async ({ customerId, productId, issueDescription, date, timeSlot }) => {
    const result = getDb()
      .prepare(
        `INSERT INTO appointments (customer_id, product_id, issue_description, scheduled_date, time_slot)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(customerId, productId, issueDescription, date, timeSlot);

    const appointment = getDb()
      .prepare("SELECT * FROM appointments WHERE id = ?")
      .get(result.lastInsertRowid);
    return {
      content: [{ type: "text" as const, text: JSON.stringify(appointment) }],
    };
  }
);

// --- Tool: get_pending_approvals ---
server.tool(
  "get_pending_approvals",
  "List all claims that are pending human approval",
  {},
  async () => {
    const rows = getDb()
      .prepare(
        `SELECT cl.*, c.client_id, c.name as customer_name
         FROM claims cl
         JOIN customers c ON cl.customer_id = c.id
         WHERE cl.status = 'pending'
         ORDER BY cl.created_at DESC`
      )
      .all();
    return {
      content: [{ type: "text" as const, text: JSON.stringify(rows) }],
    };
  }
);

// --- Start server ---
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[mcp] Customer Support DB MCP server running on stdio");
}

main().catch((err) => {
  console.error("[mcp] Fatal:", err);
  process.exit(1);
});
