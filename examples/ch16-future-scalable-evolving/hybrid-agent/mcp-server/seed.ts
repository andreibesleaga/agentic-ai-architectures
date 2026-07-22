/**
 * Seed `data/local.db` with ~50 synthetic orders the first time the MCP
 * server starts. Idempotent — re-running is a no-op once the table exists.
 *
 * Uses `bun:sqlite` (built into bun runtime — same call shape as
 * `better-sqlite3`, no native binding to compile).
 */
import { Database } from "bun:sqlite";
import * as fs from "node:fs";
import * as path from "node:path";

const DB_DIR =
  process.env.MCP_DB_DIR ?? path.resolve(import.meta.dirname, "../data");
const DB_PATH = path.join(DB_DIR, "local.db");

// zod 4's `.uuid()` enforces RFC 4122 version/variant nibbles (zod 3's was
// looser and accepted these as plain "0000..." strings) — use the nil-UUID
// convention of a version-4/variant-8 nibble pair so these still validate.
const FIXED_CUSTOMERS = [
  "00000000-0000-4000-8000-000000000001",
  "00000000-0000-4000-8000-000000000002",
  "00000000-0000-4000-8000-000000000003",
];

const STATUSES = ["pending", "shipped", "delivered", "refunded"] as const;

export function openDatabase(): Database {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  return new Database(DB_PATH);
}

export function seedIfEmpty(db: Database): { inserted: number } {
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      status TEXT NOT NULL,
      total REAL NOT NULL,
      created_at TEXT NOT NULL
    )
  `);

  const existing = db.prepare("SELECT COUNT(*) AS n FROM orders").get() as {
    n: number;
  };
  if (existing.n > 0) return { inserted: 0 };

  const insert = db.prepare(
    "INSERT INTO orders (id, customer_id, status, total, created_at) VALUES (?, ?, ?, ?, ?)",
  );
  const insertMany = db.transaction(() => {
    let n = 0;
    for (let i = 0; i < 50; i++) {
      const customer = FIXED_CUSTOMERS[i % FIXED_CUSTOMERS.length];
      const status = STATUSES[i % STATUSES.length];
      insert.run(
        `ord-${String(i).padStart(4, "0")}`,
        customer,
        status,
        Math.round((10 + i * 1.37) * 100) / 100,
        new Date(2026, 0, 1 + i).toISOString(),
      );
      n++;
    }
    return n;
  });
  const inserted = insertMany();
  return { inserted };
}

if (import.meta.main) {
  const db = openDatabase();
  const r = seedIfEmpty(db);
  db.close();
  process.stdout.write(
    `[seed] db=${DB_PATH} inserted=${r.inserted}\n` +
      (r.inserted === 0
        ? "[seed] already populated; nothing to do.\n"
        : "[seed] ok.\n"),
  );
}
