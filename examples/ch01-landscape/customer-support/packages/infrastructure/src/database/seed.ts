#!/usr/bin/env node
/**
 * CLI script: seeds the SQLite database with mock data.
 * Run: pnpm --filter @customer-support/infrastructure db:seed
 */
import { mkdirSync } from "fs";
import { dirname } from "path";
import { seedDb, closeDb } from "./client.js";

const dbPath = process.env.DB_PATH || new URL("../../../data/support.db", import.meta.url).pathname;
mkdirSync(dirname(dbPath), { recursive: true });

try {
  seedDb();
  console.log("[seed] Done.");
} finally {
  closeDb();
}
