import { IAuditLogger } from "../domain/audit-logger";
import { ICircuitBreaker } from "../domain/circuit-breaker";
import { IPolicyEngine } from "../domain/policy-engine";
import { ISemanticFirewall } from "../domain/semantic-firewall";
import { ChatCompletionRequest, JwtClaims, PipelineResult } from "../domain/types";

export interface RequestPipelineDeps {
  firewall: ISemanticFirewall;
  circuitBreaker: ICircuitBreaker;
  policyEngine: IPolicyEngine;
  auditLogger: IAuditLogger;
  contentSafetyEnabled: boolean;
}

/**
 * Orchestrates the compliance guard chain.
 * Order: Circuit Breaker → Semantic Firewall → Policy Engine → forward.
 * Audit log written for every request regardless of outcome.
 */
export class RequestPipeline {
  private readonly firewall: ISemanticFirewall;
  private readonly circuitBreaker: ICircuitBreaker;
  private readonly policyEngine: IPolicyEngine;
  private readonly auditLogger: IAuditLogger;
  private readonly contentSafetyEnabled: boolean;

  constructor(deps: RequestPipelineDeps) {
    this.firewall = deps.firewall;
    this.circuitBreaker = deps.circuitBreaker;
    this.policyEngine = deps.policyEngine;
    this.auditLogger = deps.auditLogger;
    this.contentSafetyEnabled = deps.contentSafetyEnabled;
  }

  async process(
    claims: JwtClaims,
    body: ChatCompletionRequest,
    rawBody: string,
  ): Promise<PipelineResult> {
    // 1. Circuit breaker — short-circuit before any evaluation
    if (this.circuitBreaker.isOpen()) {
      const result: PipelineResult = {
        action: "blocked",
        statusCode: 503,
        reason: "Circuit breaker is open — upstream temporarily unavailable",
        violations: [],
      };
      await this.auditLogger.log(
        {
          agentId: claims.sub,
          action: "blocked",
          reason: result.reason,
          model: body.model,
          policyViolations: [],
        },
        rawBody,
      );
      return result;
    }

    // 2. Semantic firewall — prompt injection detection
    if (this.contentSafetyEnabled) {
      const firewallVerdict = this.firewall.evaluate(body);
      if (!firewallVerdict.allowed) {
        const result: PipelineResult = {
          action: "blocked",
          statusCode: 403,
          reason: firewallVerdict.reason,
          violations: [firewallVerdict.reason ?? "Prompt injection detected"],
        };
        await this.auditLogger.log(
          {
            agentId: claims.sub,
            action: "blocked",
            reason: result.reason,
            model: body.model,
            policyViolations: result.violations,
          },
          rawBody,
        );
        return result;
      }
    }

    // 3. Policy engine — YAML rule evaluation
    const policyResult = this.policyEngine.evaluate(claims, body);
    if (!policyResult.allowed) {
      const result: PipelineResult = {
        action: "blocked",
        statusCode: 403,
        reason: `Policy violation: ${policyResult.violations.join("; ")}`,
        violations: policyResult.violations,
      };
      await this.auditLogger.log(
        {
          agentId: claims.sub,
          action: "blocked",
          reason: result.reason,
          model: body.model,
          policyViolations: policyResult.violations,
        },
        rawBody,
      );
      return result;
    }

    // 4. All guards passed — the role's token limit always applies to the forwarded request.
    const roleLimit = this.policyEngine.roleMaxTokens(claims);
    const capped =
      roleLimit !== undefined && (typeof body.max_tokens !== "number" || body.max_tokens > roleLimit);
    if (capped) {
      body.max_tokens = roleLimit;
    }
    // The text forwarded upstream and the text the audit log hashes are the same string.
    const forwardBody = capped ? JSON.stringify(body) : rawBody;
    const result: PipelineResult = {
      action: "forwarded",
      statusCode: 200,
      violations: [],
      forwardBody,
    };
    await this.auditLogger.log(
      {
        agentId: claims.sub,
        action: "forwarded",
        model: body.model,
        tokenCount: body.max_tokens,
        policyViolations: [],
      },
      forwardBody,
    );
    return result;
  }
}
