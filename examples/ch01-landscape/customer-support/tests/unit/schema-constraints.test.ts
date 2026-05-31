/**
 * Tests for database schema fixes:
 * - Fix #10: CHECK constraints on enum columns
 * - Validates schema SQL contains proper CHECK constraints
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.resolve(__dirname, "../../packages/infrastructure/src/database/schema.sql");
const schema = readFileSync(SCHEMA_PATH, "utf-8");

describe("Schema CHECK Constraints", () => {
  it("warranties.tier has CHECK constraint for basic/extended/premium", () => {
    expect(schema).toMatch(/tier\s+TEXT\s+NOT NULL\s+CHECK\s*\(\s*tier\s+IN\s*\(\s*'basic'\s*,\s*'extended'\s*,\s*'premium'\s*\)/i);
  });

  it("warranties.status has CHECK constraint for active/expired/claimed", () => {
    expect(schema).toMatch(/CHECK\s*\(\s*status\s+IN\s*\(\s*'active'\s*,\s*'expired'\s*,\s*'claimed'\s*\)/i);
  });

  it("claims.type has CHECK constraint for replacement/refund/repair", () => {
    expect(schema).toMatch(/CHECK\s*\(\s*type\s+IN\s*\(\s*'replacement'\s*,\s*'refund'\s*,\s*'repair'\s*\)/i);
  });

  it("claims.status has CHECK constraint including pending", () => {
    expect(schema).toMatch(/CHECK\s*\(\s*status\s+IN\s*\(\s*'pending'\s*,\s*'approved'\s*,\s*'rejected'\s*,\s*'completed'\s*\)/i);
  });

  it("orders.status has CHECK constraint", () => {
    expect(schema).toMatch(/CHECK\s*\(\s*status\s+IN\s*\(\s*'ordered'\s*,\s*'processing'\s*,\s*'delivered'\s*,\s*'returned'\s*\)/i);
  });

  it("appointments.status has CHECK constraint", () => {
    expect(schema).toMatch(/CHECK\s*\(\s*status\s+IN\s*\(\s*'scheduled'\s*,\s*'completed'\s*,\s*'cancelled'\s*\)/i);
  });
});

describe("Schema Structure", () => {
  it("has all 6 tables", () => {
    const tables = ["customers", "products", "warranties", "orders", "claims", "appointments"];
    for (const table of tables) {
      expect(schema).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
  });

  it("claims table has foreign keys", () => {
    expect(schema).toMatch(/warranty_id\s+INTEGER\s+REFERENCES\s+warranties/);
    expect(schema).toMatch(/order_id\s+INTEGER\s+REFERENCES\s+orders/);
  });

  it("claims table defaults status to pending", () => {
    expect(schema).toMatch(/status\s+TEXT\s+DEFAULT\s+'pending'/);
  });
});
