import { describe, it, expect } from "vitest";
import { assessEncryptionPosture } from "../../src/infrastructure/encryption-policy-validator";
import { Config } from "../../src/config";
import { PolicyFile } from "../../src/domain/types";

function makeConfig(overrides: Partial<Config> = {}): Config {
  return {
    port: 8080,
    upstreamUrl: "https://api.openai.com",
    upstreamApiKey: "test-key",
    jwtSecret: "test-secret",
    policyFile: "./policies.yml",
    auditLogFile: "./audit.jsonl",
    agentTlsTerminated: false,
    auditLogEncryptedAtRest: false,
    tlsKeyFile: undefined,
    tlsCertFile: undefined,
    circuitBreakerThreshold: 10,
    circuitBreakerWindowMs: 60_000,
    rateLimitMax: 60,
    rateLimitWindowMs: 60_000,
    ...overrides,
  };
}

function makePolicy(overrides: Partial<PolicyFile["encryption"]> = {}): PolicyFile {
  return {
    version: "1.0",
    roles: {},
    pii: { action: "block", patterns: [] },
    content_safety: { prompt_injection: true, blocked_command_patterns: [], blocked_attack_patterns: [] },
    eu_ai_act: { transparency_headers: true, log_retention_days: 365 },
    encryption: {
      in_transit: {
        action: "block",
        require_tls_upstream: true,
        require_tls_for_agent_connections: false,
        allow_insecure_loopback: true,
        ...(overrides?.in_transit ?? {}),
      },
      at_rest: {
        action: "notify",
        require_encrypted_audit_logs: true,
        ...(overrides?.at_rest ?? {}),
      },
    },
    rate_limit: { window_ms: 60_000, max_requests: 60 },
  };
}

describe("assessEncryptionPosture", () => {
  it("blocks non-HTTPS upstreams when no loopback exception applies", () => {
    const assessment = assessEncryptionPosture(
      makeConfig({ upstreamUrl: "http://example.com" }),
      makePolicy(),
    );

    expect(assessment.errors[0]).toContain("must use HTTPS");
  });

  it("warns instead of blocking for plaintext loopback upstream exceptions", () => {
    const assessment = assessEncryptionPosture(
      makeConfig({ upstreamUrl: "http://localhost:11434" }),
      makePolicy(),
    );

    expect(assessment.errors).toHaveLength(0);
    expect(assessment.warnings[0]).toContain("plaintext loopback transport");
  });

  it("warns when audit log encryption at rest is not attested", () => {
    const assessment = assessEncryptionPosture(
      makeConfig(),
      makePolicy(),
    );

    expect(assessment.warnings.some((warning) => warning.includes("AUDIT_LOG_ENCRYPTED_AT_REST"))).toBe(true);
  });

  it("blocks when agent transport TLS is required but not attested", () => {
    const assessment = assessEncryptionPosture(
      makeConfig(),
      makePolicy({ in_transit: { action: "block", require_tls_for_agent_connections: true, require_tls_upstream: true, allow_insecure_loopback: true } }),
    );

    expect(assessment.errors[0]).toContain("AGENT_TLS_TERMINATED");
  });

  it("passes cleanly when all encryption attestations are satisfied", () => {
    const assessment = assessEncryptionPosture(
      makeConfig({ agentTlsTerminated: true, auditLogEncryptedAtRest: true }),
      makePolicy({ in_transit: { action: "block", require_tls_for_agent_connections: true, require_tls_upstream: true, allow_insecure_loopback: true } }),
    );

    expect(assessment.errors).toHaveLength(0);
    expect(assessment.warnings).toHaveLength(0);
  });

  it("passes agent transport encryption when a native HTTPS listener is configured", () => {
    const assessment = assessEncryptionPosture(
      makeConfig({ tlsKeyFile: "./dev-key.pem", tlsCertFile: "./dev-cert.pem" }),
      makePolicy({ in_transit: { action: "block", require_tls_for_agent_connections: true, require_tls_upstream: true, allow_insecure_loopback: true } }),
    );

    expect(assessment.errors).toHaveLength(0);
  });
});