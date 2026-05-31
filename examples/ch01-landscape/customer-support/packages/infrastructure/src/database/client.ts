import Database from "better-sqlite3";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const DB_PATH = process.env.DB_PATH || join(__dirname, "../../../data/support.db");

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
  }
  return db;
}

export function initDb(): Database.Database {
  const database = getDb();
  const schema = readFileSync(join(__dirname, "schema.sql"), "utf-8");
  database.exec(schema);
  return database;
}

export function seedDb(): void {
  const database = initDb();
  const seed = readFileSync(join(__dirname, "seed.sql"), "utf-8");
  database.exec(seed);
  console.log("[db] Database seeded successfully.");
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
