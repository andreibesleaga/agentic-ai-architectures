import * as crypto from "crypto";

const secret = process.env.JWT_SECRET ?? "dev-secret-change-me-in-production";

const header = { alg: "HS256", typ: "JWT" };
const now = Math.floor(Date.now() / 1000);
const payload = {
  sub: "agent-001",
  roles: ["researcher"],
  allowedModels: ["gpt-4o", "gpt-4o-mini"],
  maxTokens: 4096,
  dataBoundary: "eu",
  iat: now,
  exp: now + 3600, // 1 hour
};

function base64url(input: string): string {
  return Buffer.from(input).toString("base64url");
}

const headerB64 = base64url(JSON.stringify(header));
const payloadB64 = base64url(JSON.stringify(payload));
const signature = crypto
  .createHmac("sha256", secret)
  .update(`${headerB64}.${payloadB64}`)
  .digest("base64url");

const token = `${headerB64}.${payloadB64}.${signature}`;

console.log("JWT Token (valid 1 hour):");
console.log(token);
console.log("\nPayload:");
console.log(JSON.stringify(payload, null, 2));
console.log(`\nUsage:\ncurl -X POST http://localhost:8080/v1/chat/completions \\
  -H "Authorization: Bearer ${token}" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"gpt-4o","messages":[{"role":"user","content":"Hello"}]}'`);
