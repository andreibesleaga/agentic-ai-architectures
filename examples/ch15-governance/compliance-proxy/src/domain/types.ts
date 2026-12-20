/** JWT payload embedded in agent tokens. */
export interface JwtClaims {
  sub: string;
  roles: string[];
  allowedModels: string[];
  maxTokens: number;
  dataBoundary?: string;
  iat: number;
  exp: number;
}

/** A single message in an OpenAI chat completion request. */
export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  name?: string;
  tool_call_id?: string;
}

/** Subset of OpenAI chat completion request we inspect. */
export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  max_tokens?: number;
  tools?: Array<{ type: string; function: { name: string } }>;
  [key: string]: unknown;
}

/** Single entry in the append-only audit log. */
export interface AuditEntry {
  id: string;
  timestamp: string;
  agentId: string;
  action: "forwarded" | "blocked";
  reason?: string;
  model: string;
  tokenCount?: number;
  policyViolations: string[];
  requestHash: string;
  previousHash: string;
  entryHash: string;
}

/** Result of policy evaluation. */
export interface PolicyResult {
  allowed: boolean;
  violations: string[];
}

/** Firewall verdict (matches kaiban interface pattern). */
export interface FirewallVerdict {
  allowed: boolean;
  reason?: string;
}

/** Result returned by the request pipeline. */
export interface PipelineResult {
  action: "forwarded" | "blocked";
  statusCode: number;
  reason?: string;
  violations: string[];
  upstreamResponse?: unknown;
  /** The text to send upstream when forwarded; the forwarded audit record hashes this same text. */
  forwardBody?: string;
}

/** PII detection result. */
export interface PiiMatch {
  type: string;
  value: string;
}

/** YAML policy file schema types. */
export interface PolicyRole {
  allowed_models: string[];
  max_tokens: number;
  tools: string[];
}

export interface PiiPattern {
  name: string;
  regex: string;
}

export interface PolicyFile {
  version: string;
  roles: Record<string, PolicyRole>;
  pii: {
    action: "block" | "redact" | "warn";
    patterns: PiiPattern[];
  };
  content_safety: {
    prompt_injection: boolean;
    blocked_command_patterns?: PiiPattern[];
    blocked_attack_patterns?: PiiPattern[];
  };
  eu_ai_act: {
    transparency_headers: boolean;
    log_retention_days: number;
  };
  encryption?: {
    in_transit: {
      action: "block" | "notify";
      require_tls_upstream: boolean;
      require_tls_for_agent_connections: boolean;
      allow_insecure_loopback: boolean;
    };
    at_rest: {
      action: "block" | "notify";
      require_encrypted_audit_logs: boolean;
    };
  };
  rate_limit: {
    window_ms: number;
    max_requests: number;
  };
}
