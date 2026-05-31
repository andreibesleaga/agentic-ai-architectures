import { AuditEntry } from "./types";

export type AuditInput = Omit<AuditEntry, "id" | "timestamp" | "requestHash" | "previousHash" | "entryHash">;

export interface IAuditLogger {
  log(input: AuditInput, requestBody: string): Promise<AuditEntry>;
}
