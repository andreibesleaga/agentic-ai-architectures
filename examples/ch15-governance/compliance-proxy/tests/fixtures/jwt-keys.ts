import * as crypto from "crypto";
import { JwtClaims } from "../../src/domain/types";

export const TEST_JWT_SECRET = "test-secret-for-compliance-proxy-unit-tests";

export function makeTestClaims(overrides: Partial<JwtClaims> = {}): JwtClaims {
  const now = Math.floor(Date.now() / 1000);
  return {
    sub: "agent-001",
    roles: ["researcher"],
    allowedModels: ["gpt-4o", "gpt-4o-mini"],
    maxTokens: 4096,
    iat: now,
    exp: now + 3600,
    ...overrides,
  };
}

export function signJwt(payload: JwtClaims, secret: string = TEST_JWT_SECRET): string {
  const header = { alg: "HS256", typ: "JWT" };
  const headerB64 = Buffer.from(JSON.stringify(header)).toString("base64url");
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest("base64url");
  return `${headerB64}.${payloadB64}.${signature}`;
}
