import { describe, it, expect } from "vitest";
import * as path from "path";
import { YamlPolicyEngine } from "../../src/infrastructure/yaml-policy-engine";
import { ChatCompletionRequest } from "../../src/domain/types";
import { makeTestClaims } from "../fixtures/jwt-keys";

const FIXTURE_POLICY = path.resolve(__dirname, "../fixtures/policies.yml");

function makeRequest(overrides: Partial<ChatCompletionRequest> = {}): ChatCompletionRequest {
  return {
    model: "gpt-4o",
    messages: [{ role: "user", content: "Hello" }],
    ...overrides,
  };
}

describe("YamlPolicyEngine", () => {
  const engine = new YamlPolicyEngine(FIXTURE_POLICY);

  it("allows valid request matching role permissions", () => {
    const claims = makeTestClaims({ roles: ["researcher"] });
    const result = engine.evaluate(claims, makeRequest());
    expect(result.allowed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it("reports the role's token limit, or none for an unknown role", () => {
    expect(engine.roleMaxTokens(makeTestClaims({ roles: ["researcher"] }))).toBe(4096);
    expect(engine.roleMaxTokens(makeTestClaims({ roles: ["writer"] }))).toBe(2048);
    expect(engine.roleMaxTokens(makeTestClaims({ roles: ["nobody"] }))).toBeUndefined();
  });

  it("rejects model not in role allowlist", () => {
    const claims = makeTestClaims({ roles: ["writer"] });
    const result = engine.evaluate(claims, makeRequest({ model: "gpt-4o" }));
    expect(result.allowed).toBe(false);
    expect(result.violations[0]).toContain("Model");
    expect(result.violations[0]).toContain("not allowed");
  });

  it("rejects max_tokens exceeding role limit", () => {
    const claims = makeTestClaims({ roles: ["researcher"] });
    const result = engine.evaluate(claims, makeRequest({ max_tokens: 10000 }));
    expect(result.allowed).toBe(false);
    expect(result.violations[0]).toContain("max_tokens");
  });

  it("rejects tools not in role allowlist", () => {
    const claims = makeTestClaims({ roles: ["researcher"] });
    const request = makeRequest({
      tools: [{ type: "function", function: { name: "delete_files" } }],
    });
    const result = engine.evaluate(claims, request);
    expect(result.allowed).toBe(false);
    expect(result.violations[0]).toContain("Tool");
  });

  it("allows any tool for roles with wildcard tools", () => {
    const claims = makeTestClaims({ roles: ["writer"] });
    const request = makeRequest({
      model: "gpt-4o-mini",
      tools: [{ type: "function", function: { name: "anything" } }],
    });
    const result = engine.evaluate(claims, request);
    expect(result.allowed).toBe(true);
  });

  it("rejects request with PII (email)", () => {
    const claims = makeTestClaims({ roles: ["researcher"] });
    const request = makeRequest({
      messages: [{ role: "user", content: "Send to john@example.com" }],
    });
    const result = engine.evaluate(claims, request);
    expect(result.allowed).toBe(false);
    expect(result.violations[0]).toContain("PII");
    expect(result.violations[0]).toContain("email");
  });

  it("rejects request with PII (SSN)", () => {
    const claims = makeTestClaims({ roles: ["researcher"] });
    const request = makeRequest({
      messages: [{ role: "user", content: "SSN is 123-45-6789" }],
    });
    const result = engine.evaluate(claims, request);
    expect(result.allowed).toBe(false);
    expect(result.violations[0]).toContain("PII");
  });

  it("rejects unknown role", () => {
    const claims = makeTestClaims({ roles: ["hacker"] });
    const result = engine.evaluate(claims, makeRequest());
    expect(result.allowed).toBe(false);
    expect(result.violations[0]).toContain("No matching role");
  });

  it("collects multiple violations", () => {
    const claims = makeTestClaims({ roles: ["researcher"] });
    const request = makeRequest({
      model: "gpt-4-turbo",
      max_tokens: 50000,
      messages: [{ role: "user", content: "Email john@test.com" }],
    });
    const result = engine.evaluate(claims, request);
    expect(result.allowed).toBe(false);
    expect(result.violations.length).toBeGreaterThanOrEqual(2);
  });
});
