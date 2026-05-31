/**
 * Ch16 §16.7.1 acceptance (d) — write a reflection to the §6.4 Experience
 * Buffer on exhaustion. We keep it as a JSONL file so the hook is portable
 * (you can swap the path for an S3 bucket, a vector DB, or stdout without
 * touching the orchestrator).
 */
import * as fs from "node:fs/promises";

export interface Reflection {
  at: string; // ISO timestamp
  goal: string;
  reason: string;
  iterations: number;
  trace: unknown[];
}

export async function writeReflection(
  path: string,
  r: Omit<Reflection, "at">,
): Promise<void> {
  const record: Reflection = { at: new Date().toISOString(), ...r };
  await fs.appendFile(path, JSON.stringify(record) + "\n", "utf-8");
}
