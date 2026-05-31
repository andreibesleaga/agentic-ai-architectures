import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { FileAuditLogger } from "../../src/infrastructure/file-audit-logger";

describe("FileAuditLogger", () => {
  let tmpDir: string;
  let logPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "audit-test-"));
    logPath = path.join(tmpDir, "audit.jsonl");
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("creates a log entry with all required fields", async () => {
    const logger = new FileAuditLogger(logPath);
    const entry = await logger.log(
      {
        agentId: "agent-001",
        action: "forwarded",
        model: "gpt-4o",
        policyViolations: [],
      },
      '{"model":"gpt-4o"}',
    );

    expect(entry.id).toBeTruthy();
    expect(entry.timestamp).toBeTruthy();
    expect(entry.agentId).toBe("agent-001");
    expect(entry.action).toBe("forwarded");
    expect(entry.requestHash).toBeTruthy();
    expect(entry.entryHash).toBeTruthy();
    expect(entry.previousHash).toBe("0".repeat(64));
  });

  it("writes JSONL to file", async () => {
    const logger = new FileAuditLogger(logPath);
    await logger.log(
      { agentId: "a1", action: "forwarded", model: "gpt-4o", policyViolations: [] },
      "body1",
    );

    const content = fs.readFileSync(logPath, "utf-8").trim();
    const parsed = JSON.parse(content);
    expect(parsed.agentId).toBe("a1");
  });

  it("creates the audit file with owner-only permissions", async () => {
    const logger = new FileAuditLogger(logPath);
    await logger.log(
      { agentId: "a1", action: "forwarded", model: "gpt-4o", policyViolations: [] },
      "body1",
    );

    const mode = fs.statSync(logPath).mode & 0o777;
    expect(mode).toBe(0o600);
  });

  it("chains hashes — second entry references first", async () => {
    const logger = new FileAuditLogger(logPath);
    const first = await logger.log(
      { agentId: "a1", action: "forwarded", model: "gpt-4o", policyViolations: [] },
      "body1",
    );
    const second = await logger.log(
      { agentId: "a2", action: "blocked", model: "gpt-4o", reason: "PII", policyViolations: ["PII"] },
      "body2",
    );

    expect(second.previousHash).toBe(first.entryHash);
  });

  it("recovers chain head from existing file", async () => {
    const logger1 = new FileAuditLogger(logPath);
    const entry = await logger1.log(
      { agentId: "a1", action: "forwarded", model: "gpt-4o", policyViolations: [] },
      "body",
    );

    // Create a new logger instance (simulates restart)
    const logger2 = new FileAuditLogger(logPath);
    const nextEntry = await logger2.log(
      { agentId: "a2", action: "forwarded", model: "gpt-4o", policyViolations: [] },
      "body2",
    );

    expect(nextEntry.previousHash).toBe(entry.entryHash);
  });

  it("starts with zero hash for non-existent file", async () => {
    const logger = new FileAuditLogger(path.join(tmpDir, "new.jsonl"));
    const entry = await logger.log(
      { agentId: "a1", action: "forwarded", model: "gpt-4o", policyViolations: [] },
      "body",
    );
    expect(entry.previousHash).toBe("0".repeat(64));
  });

  it("logs blocked entries with reason and violations", async () => {
    const logger = new FileAuditLogger(logPath);
    const entry = await logger.log(
      {
        agentId: "a1",
        action: "blocked",
        model: "gpt-4o",
        reason: "PII detected: [email]",
        policyViolations: ["PII detected: [email]"],
      },
      "body",
    );
    expect(entry.action).toBe("blocked");
    expect(entry.reason).toBe("PII detected: [email]");
    expect(entry.policyViolations).toEqual(["PII detected: [email]"]);
  });
});
