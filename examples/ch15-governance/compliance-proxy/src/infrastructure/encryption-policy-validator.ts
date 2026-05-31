import { Config, hasDirectTlsListener } from "../config";
import { PolicyFile } from "../domain/types";

export interface EncryptionPostureAssessment {
  errors: string[];
  warnings: string[];
}

export function assessEncryptionPosture(
  config: Config,
  policy: PolicyFile,
): EncryptionPostureAssessment {
  const assessment: EncryptionPostureAssessment = { errors: [], warnings: [] };
  const encryption = policy.encryption;

  if (!encryption) {
    return assessment;
  }

  const upstream = new URL(config.upstreamUrl);
  const loopbackHost = isLoopbackHost(upstream.hostname);

  if (encryption.in_transit.require_tls_upstream && upstream.protocol !== "https:") {
    if (loopbackHost && encryption.in_transit.allow_insecure_loopback) {
      assessment.warnings.push(
        `Encryption in transit warning: upstream ${config.upstreamUrl} uses plaintext loopback transport under an explicit local-development exception.`,
      );
    } else {
      pushFinding(
        assessment,
        encryption.in_transit.action,
        `Encryption in transit violation: upstream ${config.upstreamUrl} must use HTTPS.`,
      );
    }
  }

  if (
    encryption.in_transit.require_tls_for_agent_connections
    && !config.agentTlsTerminated
    && !hasDirectTlsListener(config)
  ) {
    pushFinding(
      assessment,
      encryption.in_transit.action,
      "Encryption in transit attestation missing: set AGENT_TLS_TERMINATED=true when the proxy is deployed behind HTTPS or mTLS, or configure TLS_KEY_FILE and TLS_CERT_FILE for a native HTTPS listener.",
    );
  }

  if (encryption.at_rest.require_encrypted_audit_logs && !config.auditLogEncryptedAtRest) {
    pushFinding(
      assessment,
      encryption.at_rest.action,
      "Encryption at rest attestation missing: set AUDIT_LOG_ENCRYPTED_AT_REST=true when audit logs are stored on encrypted disks or managed encrypted storage.",
    );
  }

  return assessment;
}

function pushFinding(
  assessment: EncryptionPostureAssessment,
  action: "block" | "notify",
  message: string,
): void {
  if (action === "block") {
    assessment.errors.push(message);
    return;
  }

  assessment.warnings.push(message);
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}