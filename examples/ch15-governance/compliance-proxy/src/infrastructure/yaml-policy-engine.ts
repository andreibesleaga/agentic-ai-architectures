import * as fs from "fs";
import * as yaml from "js-yaml";
import { IPolicyEngine } from "../domain/policy-engine";
import {
  ChatCompletionRequest,
  JwtClaims,
  PolicyFile,
  PolicyResult,
  PolicyRole,
} from "../domain/types";
import { PiiDetector } from "./pii-detector";

export class YamlPolicyEngine implements IPolicyEngine {
  private readonly policy: PolicyFile;
  private readonly piiDetector: PiiDetector;

  constructor(policyFilePath: string) {
    const raw = fs.readFileSync(policyFilePath, "utf-8");
    this.policy = yaml.load(raw) as PolicyFile;
    this.piiDetector = new PiiDetector(this.policy.pii.patterns);
  }

  /** Construct from an already-parsed PolicyFile (useful for testing). */
  static fromPolicy(policy: PolicyFile): YamlPolicyEngine {
    const engine = Object.create(YamlPolicyEngine.prototype) as YamlPolicyEngine;
    Object.assign(engine, { policy, piiDetector: new PiiDetector(policy.pii.patterns) });
    return engine;
  }

  evaluate(claims: JwtClaims, request: ChatCompletionRequest): PolicyResult {
    const violations: string[] = [];

    const role = this.resolveRole(claims.roles);
    if (!role) {
      violations.push(`No matching role found for roles: [${claims.roles.join(", ")}]`);
      return { allowed: false, violations };
    }

    if (!role.allowed_models.includes(request.model)) {
      violations.push(
        `Model "${request.model}" not allowed for role. Allowed: [${role.allowed_models.join(", ")}]`,
      );
    }

    if (request.max_tokens !== undefined && request.max_tokens > role.max_tokens) {
      violations.push(
        `max_tokens ${request.max_tokens} exceeds role limit of ${role.max_tokens}`,
      );
    }

    if (request.tools && request.tools.length > 0 && !role.tools.includes("*")) {
      for (const tool of request.tools) {
        if (!role.tools.includes(tool.function.name)) {
          violations.push(`Tool "${tool.function.name}" not allowed for role`);
        }
      }
    }

    if (this.policy.pii.action === "block") {
      const allContent = request.messages
        .map((m) => m.content ?? "")
        .join(" ");
      const piiMatches = this.piiDetector.detect(allContent);
      if (piiMatches.length > 0) {
        const types = [...new Set(piiMatches.map((m) => m.type))];
        violations.push(`PII detected: [${types.join(", ")}]`);
      }
    }

    return { allowed: violations.length === 0, violations };
  }

  roleMaxTokens(claims: JwtClaims): number | undefined {
    return this.resolveRole(claims.roles)?.max_tokens;
  }

  getPolicy(): PolicyFile {
    return this.policy;
  }

  private resolveRole(roles: string[]): PolicyRole | null {
    for (const roleName of roles) {
      if (this.policy.roles[roleName]) {
        return this.policy.roles[roleName];
      }
    }
    return null;
  }
}
