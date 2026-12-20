import { describe, it, expect, vi, beforeEach } from "vitest";
import { RequestPipeline } from "../../src/application/request-pipeline";
import { ISemanticFirewall } from "../../src/domain/semantic-firewall";
import { ICircuitBreaker } from "../../src/domain/circuit-breaker";
import { IPolicyEngine } from "../../src/domain/policy-engine";
import { IAuditLogger } from "../../src/domain/audit-logger";
import { ChatCompletionRequest, AuditEntry } from "../../src/domain/types";
import { makeTestClaims } from "../fixtures/jwt-keys";

function makeRequest(): ChatCompletionRequest {
  return {
    model: "gpt-4o",
    messages: [{ role: "user", content: "Hello" }],
  };
}

function makeMockEntry(): AuditEntry {
  return {
    id: "test-id",
    timestamp: new Date().toISOString(),
    agentId: "agent-001",
    action: "forwarded",
    model: "gpt-4o",
    policyViolations: [],
    requestHash: "abc",
    previousHash: "0".repeat(64),
    entryHash: "def",
  };
}

describe("RequestPipeline", () => {
  let firewall: ISemanticFirewall;
  let circuitBreaker: ICircuitBreaker;
  let policyEngine: IPolicyEngine;
  let auditLogger: IAuditLogger;
  let pipeline: RequestPipeline;

  beforeEach(() => {
    firewall = { evaluate: vi.fn().mockReturnValue({ allowed: true }) };
    circuitBreaker = {
      isOpen: vi.fn().mockReturnValue(false),
      recordSuccess: vi.fn(),
      recordFailure: vi.fn(),
    };
    policyEngine = {
      evaluate: vi.fn().mockReturnValue({ allowed: true, violations: [] }),
      roleMaxTokens: vi.fn().mockReturnValue(undefined),
    };
    auditLogger = { log: vi.fn().mockResolvedValue(makeMockEntry()) };

    pipeline = new RequestPipeline({ firewall, circuitBreaker, policyEngine, auditLogger, contentSafetyEnabled: true });
  });

  it("forwards when all guards pass", async () => {
    const claims = makeTestClaims();
    const result = await pipeline.process(claims, makeRequest(), "{}");

    expect(result.action).toBe("forwarded");
    expect(result.statusCode).toBe(200);
    expect(auditLogger.log).toHaveBeenCalledOnce();
  });

  it("blocks with 503 when circuit breaker is open", async () => {
    (circuitBreaker.isOpen as ReturnType<typeof vi.fn>).mockReturnValue(true);

    const claims = makeTestClaims();
    const result = await pipeline.process(claims, makeRequest(), "{}");

    expect(result.action).toBe("blocked");
    expect(result.statusCode).toBe(503);
    expect(result.reason).toContain("Circuit breaker");
    expect(firewall.evaluate).not.toHaveBeenCalled(); // Short-circuited
    expect(auditLogger.log).toHaveBeenCalledOnce();
  });

  it("blocks with 403 when firewall detects injection", async () => {
    (firewall.evaluate as ReturnType<typeof vi.fn>).mockReturnValue({
      allowed: false,
      reason: "Blocked: injection pattern",
    });

    const claims = makeTestClaims();
    const result = await pipeline.process(claims, makeRequest(), "{}");

    expect(result.action).toBe("blocked");
    expect(result.statusCode).toBe(403);
    expect(result.reason).toContain("injection");
    expect(policyEngine.evaluate).not.toHaveBeenCalled(); // Short-circuited
    expect(auditLogger.log).toHaveBeenCalledOnce();
  });

  it("blocks with 403 when policy engine rejects", async () => {
    (policyEngine.evaluate as ReturnType<typeof vi.fn>).mockReturnValue({
      allowed: false,
      violations: ["Model not allowed", "PII detected"],
    });

    const claims = makeTestClaims();
    const result = await pipeline.process(claims, makeRequest(), "{}");

    expect(result.action).toBe("blocked");
    expect(result.statusCode).toBe(403);
    expect(result.violations).toHaveLength(2);
    expect(auditLogger.log).toHaveBeenCalledOnce();
  });

  it("respects guard order: CB → Firewall → Policy", async () => {
    const callOrder: string[] = [];
    (circuitBreaker.isOpen as ReturnType<typeof vi.fn>).mockImplementation(() => {
      callOrder.push("cb");
      return false;
    });
    (firewall.evaluate as ReturnType<typeof vi.fn>).mockImplementation(() => {
      callOrder.push("firewall");
      return { allowed: true };
    });
    (policyEngine.evaluate as ReturnType<typeof vi.fn>).mockImplementation(() => {
      callOrder.push("policy");
      return { allowed: true, violations: [] };
    });

    const claims = makeTestClaims();
    await pipeline.process(claims, makeRequest(), "{}");

    expect(callOrder).toEqual(["cb", "firewall", "policy"]);
  });

  it("logs audit entry even when blocked", async () => {
    (circuitBreaker.isOpen as ReturnType<typeof vi.fn>).mockReturnValue(true);

    const claims = makeTestClaims();
    await pipeline.process(claims, makeRequest(), "{}");

    expect(auditLogger.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: "blocked" }),
      "{}",
    );
  });

  it("sets max_tokens to the role limit when the request has none", async () => {
    (policyEngine.roleMaxTokens as ReturnType<typeof vi.fn>).mockReturnValue(4096);
    const request = makeRequest();

    await pipeline.process(makeTestClaims(), request, "{}");

    expect(request.max_tokens).toBe(4096);
  });

  it("forwards and audits the capped text, not the text as received", async () => {
    (policyEngine.roleMaxTokens as ReturnType<typeof vi.fn>).mockReturnValue(4096);
    const request = makeRequest();

    const result = await pipeline.process(makeTestClaims(), request, "{}");

    expect(JSON.parse(result.forwardBody ?? "{}").max_tokens).toBe(4096);
    expect(auditLogger.log).toHaveBeenCalledWith(expect.objectContaining({ action: "forwarded" }), result.forwardBody);
  });

  it("forwards the text as received when nothing is capped", async () => {
    const result = await pipeline.process(makeTestClaims(), makeRequest(), "{}");

    expect(result.forwardBody).toBe("{}");
  });

  it("keeps a max_tokens that is already within the role limit", async () => {
    (policyEngine.roleMaxTokens as ReturnType<typeof vi.fn>).mockReturnValue(4096);
    const request = { ...makeRequest(), max_tokens: 100 };

    await pipeline.process(makeTestClaims(), request, "{}");

    expect(request.max_tokens).toBe(100);
  });

  it("replaces a max_tokens that is not a number with the role limit", async () => {
    (policyEngine.roleMaxTokens as ReturnType<typeof vi.fn>).mockReturnValue(4096);
    const request = { ...makeRequest(), max_tokens: "unlimited" as unknown as number };

    await pipeline.process(makeTestClaims(), request, "{}");

    expect(request.max_tokens).toBe(4096);
  });
});
