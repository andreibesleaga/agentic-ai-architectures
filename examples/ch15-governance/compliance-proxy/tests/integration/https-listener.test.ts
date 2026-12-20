import { describe, it, expect, afterEach } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as https from "https";
import * as os from "os";
import { FastifyInstance } from "fastify";
import { buildServer } from "../../src/adapters/server";
import { Config } from "../../src/config";
import { RequestPipeline } from "../../src/application/request-pipeline";
import { ProxyHandler } from "../../src/adapters/proxy-handler";
import { ISemanticFirewall } from "../../src/domain/semantic-firewall";
import { ICircuitBreaker } from "../../src/domain/circuit-breaker";
import { IPolicyEngine } from "../../src/domain/policy-engine";
import { IAuditLogger } from "../../src/domain/audit-logger";
import { AuditEntry, ChatCompletionRequest, JwtClaims, PolicyResult } from "../../src/domain/types";

const TLS_KEY_FILE = path.resolve(__dirname, "../fixtures/tls/dev-key.pem");
const TLS_CERT_FILE = path.resolve(__dirname, "../fixtures/tls/dev-cert.pem");

class AllowAllFirewall implements ISemanticFirewall {
  evaluate(): { allowed: boolean } {
    return { allowed: true };
  }
}

class ClosedBreaker implements ICircuitBreaker {
  isOpen(): boolean { return false; }
  recordSuccess(): void {}
  recordFailure(): void {}
}

class AllowAllPolicyEngine implements IPolicyEngine {
  evaluate(_claims: JwtClaims, _request: ChatCompletionRequest): PolicyResult {
    return { allowed: true, violations: [] };
  }
  roleMaxTokens(_claims: JwtClaims): number | undefined {
    return undefined;
  }
}

class NoopAuditLogger implements IAuditLogger {
  async log(): Promise<AuditEntry> {
    return {
      id: "test-id",
      timestamp: new Date().toISOString(),
      agentId: "test-agent",
      action: "forwarded",
      model: "gpt-4o",
      policyViolations: [],
      requestHash: "hash",
      previousHash: "0".repeat(64),
      entryHash: "entry-hash",
    };
  }
}

describe("Integration: optional HTTPS listener", () => {
  let app: FastifyInstance | undefined;
  let tmpDir: string | undefined;

  afterEach(async () => {
    if (app) {
      await app.close();
    }
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("serves the health endpoint over HTTPS when TLS files are configured", async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "proxy-https-"));
    const config: Config = {
      port: 0,
      upstreamUrl: "https://api.openai.com",
      upstreamApiKey: "test-key",
      jwtSecret: "test-secret",
      policyFile: path.join(tmpDir, "unused.yml"),
      auditLogFile: path.join(tmpDir, "audit.jsonl"),
      agentTlsTerminated: false,
      auditLogEncryptedAtRest: false,
      tlsKeyFile: TLS_KEY_FILE,
      tlsCertFile: TLS_CERT_FILE,
      circuitBreakerThreshold: 10,
      circuitBreakerWindowMs: 60_000,
      rateLimitMax: 60,
      rateLimitWindowMs: 60_000,
    };

    const pipeline = new RequestPipeline({
      firewall: new AllowAllFirewall(),
      circuitBreaker: new ClosedBreaker(),
      policyEngine: new AllowAllPolicyEngine(),
      auditLogger: new NoopAuditLogger(),
      contentSafetyEnabled: true,
    });

    const proxyHandler = new ProxyHandler(config, new ClosedBreaker(), false);
    app = await buildServer({ config, pipeline, proxyHandler });
    await app.listen({ port: 0, host: "127.0.0.1" });

    const address = app.server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    const body = await new Promise<string>((resolve, reject) => {
      const req = https.request(
        {
          hostname: "127.0.0.1",
          port,
          path: "/health",
          method: "GET",
          rejectUnauthorized: false,
        },
        (res) => {
          let data = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => { data += chunk; });
          res.on("end", () => resolve(data));
        },
      );
      req.on("error", reject);
      req.end();
    });

    expect(JSON.parse(body)).toEqual({ status: "ok" });
  });
});