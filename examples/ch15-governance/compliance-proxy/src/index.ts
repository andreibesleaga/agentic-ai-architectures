import { loadConfig } from "./config";
import { HeuristicFirewall, getBlockedSecurityPatterns } from "./infrastructure/heuristic-firewall";
import { SlidingWindowBreaker } from "./infrastructure/sliding-window-breaker";
import { YamlPolicyEngine } from "./infrastructure/yaml-policy-engine";
import { FileAuditLogger } from "./infrastructure/file-audit-logger";
import { assessEncryptionPosture } from "./infrastructure/encryption-policy-validator";
import { RequestPipeline } from "./application/request-pipeline";
import { ProxyHandler } from "./adapters/proxy-handler";
import { buildServer } from "./adapters/server";

async function main(): Promise<void> {
  const config = loadConfig();
  const policyEngine = new YamlPolicyEngine(config.policyFile);
  const encryptionAssessment = assessEncryptionPosture(config, policyEngine.getPolicy());

  for (const warning of encryptionAssessment.warnings) {
    console.warn(`[compliance-proxy] ${warning}`);
  }

  if (encryptionAssessment.errors.length > 0) {
    throw new Error(encryptionAssessment.errors.join(" "));
  }

  const firewall = new HeuristicFirewall(getBlockedSecurityPatterns(policyEngine.getPolicy().content_safety));
  const circuitBreaker = new SlidingWindowBreaker(
    config.circuitBreakerThreshold,
    config.circuitBreakerWindowMs,
  );
  const auditLogger = new FileAuditLogger(config.auditLogFile);

  const pipeline = new RequestPipeline({
    firewall,
    circuitBreaker,
    policyEngine,
    auditLogger,
    contentSafetyEnabled: policyEngine.getPolicy().content_safety.prompt_injection,
  });

  const proxyHandler = new ProxyHandler(
    config,
    circuitBreaker,
    policyEngine.getPolicy().eu_ai_act.transparency_headers,
  );

  const server = await buildServer({ config, pipeline, proxyHandler });

  const shutdown = async (): Promise<void> => {
    server.log.info("Shutting down gracefully...");
    await server.close();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  await server.listen({ port: config.port, host: "0.0.0.0" });
  server.log.info(`Compliance proxy listening on port ${config.port}`);
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error("Failed to start compliance proxy:", message);
  if (err instanceof Error && err.stack) {
    console.error(err.stack);
  }
  process.exit(1);
});
