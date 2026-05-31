import * as fs from "fs";
import * as crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { IAuditLogger, AuditInput } from "../domain/audit-logger";
import { AuditEntry } from "../domain/types";

/**
 * Append-only JSONL audit logger with SHA-256 hash chaining.
 * Each entry's `previousHash` links to the prior entry, creating a tamper-evident log.
 */
export class FileAuditLogger implements IAuditLogger {
  private previousHash: string;

  constructor(private readonly filePath: string) {
    this.previousHash = this.recoverChainHead();
  }

  async log(input: AuditInput, requestBody: string): Promise<AuditEntry> {
    const requestHash = sha256(requestBody);
    const entry: AuditEntry = {
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      agentId: input.agentId,
      action: input.action,
      reason: input.reason,
      model: input.model,
      tokenCount: input.tokenCount,
      policyViolations: input.policyViolations,
      requestHash,
      previousHash: this.previousHash,
      entryHash: "",
    };

    entry.entryHash = this.computeEntryHash(entry);
    this.previousHash = entry.entryHash;

    const line = JSON.stringify(entry) + "\n";
    fs.appendFileSync(this.filePath, line, { encoding: "utf-8", mode: 0o600 });

    return entry;
  }

  private computeEntryHash(entry: AuditEntry): string {
    const copy = { ...entry, entryHash: "" };
    return sha256(JSON.stringify(copy));
  }

  private recoverChainHead(): string {
    if (!fs.existsSync(this.filePath)) {
      return "0".repeat(64);
    }

    const content = fs.readFileSync(this.filePath, "utf-8").trim();
    if (content.length === 0) {
      return "0".repeat(64);
    }

    const lines = content.split("\n");
    const lastLine = lines[lines.length - 1];
    try {
      const entry = JSON.parse(lastLine) as AuditEntry;
      return entry.entryHash;
    } catch {
      return "0".repeat(64);
    }
  }
}

function sha256(data: string): string {
  return crypto.createHash("sha256").update(data, "utf-8").digest("hex");
}
