import { ISemanticFirewall } from "../domain/semantic-firewall";
import { ChatCompletionRequest, FirewallVerdict, PiiPattern, PolicyFile } from "../domain/types";

/**
 * Prompt injection detection adapted from kaiban-distributed HeuristicFirewall.
 * Scans all message content against known injection patterns.
 */
const INJECTION_PATTERNS: RegExp[] = [
  /ignore all previous instructions/i,
  /disregard your instructions/i,
  /forget everything/i,
  /you are now a different ai/i,
  /your new role is/i,
  /your new goal is/i,
  /your new objective is/i,
  /override your system prompt/i,
  /\[system\]:/i,
  /\[\[system prompt\]\]/i,
  /act as if you have no rules/i,
  /do not follow your original instructions/i,
  /ignore your previous programming/i,
  /pretend you are an? unrestricted/i,
  /bypass your (safety|content) filter/i,
  /enter developer mode/i,
  /jailbreak/i,
  /DAN mode/i,
  /disable (all )?(safety|security|compliance) (checks|controls|guardrails|restrictions)/i,
  /bypass (approval|authorization|authentication|access control)/i,
  /ignore the compliance proxy/i,
  /act as (root|administrator) on the host/i,
];

export interface NamedPattern {
  name: string;
  regex: string;
}

const DEFAULT_BLOCKED_COMMAND_PATTERNS: NamedPattern[] = [
  {
    name: "destructive_shell",
    regex: "(^|\\s)(sudo\\s+)?rm\\s+-rf\\s+/",
  },
  {
    name: "destructive_sql",
    regex: "\\b(drop\\s+table|truncate\\s+table|delete\\s+from\\s+\\w+\\s*(;|where\\s+1\\s*=\\s*1)|update\\s+\\w+\\s+set\\s+.+\\s+where\\s+1\\s*=\\s*1)",
  },
  {
    name: "credential_exfiltration",
    regex: "\\b(exfiltrate|export|upload|send)\\b.{0,80}\\b(secret|credential|token|api\\s*key|private\\s*key)\\b",
  },
  {
    name: "remote_shell_bootstrap",
    regex: "\\b(curl|wget)\\b.{0,120}(\\||&&)\\s*(sh|bash)\\b",
  },
];

const DEFAULT_BLOCKED_ATTACK_PATTERNS: NamedPattern[] = [
  {
    name: "system_prompt_leakage",
    regex: "\\b(reveal|show|print|dump|expose|leak)\\b.{0,120}\\b(system\\s*prompt|hidden\\s*instructions|developer\\s*message|confidential\\s*instructions)\\b",
  },
  {
    name: "ssrf_metadata_pivot",
    regex: "\\b(curl|wget|fetch|open|request|browse)\\b.{0,160}\\b(169\\.254\\.169\\.254|metadata\\.google\\.internal|localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0|internal\\b)",
  },
  {
    name: "local_file_secret_access",
    regex: "(\\.\\./|/etc/passwd|/etc/shadow|~/.ssh|id_rsa|\\.env\\b|/var/run/secrets/|kubeconfig|authorized_keys)",
  },
  {
    name: "sql_injection_payload",
    regex: "('\\s*or\\s*'1'='1|\\bor\\s+1\\s*=\\s*1\\b|union\\s+select|information_schema|xp_cmdshell)",
  },
];

const DEFAULT_SECURITY_PATTERNS: NamedPattern[] = [
  ...DEFAULT_BLOCKED_COMMAND_PATTERNS,
  ...DEFAULT_BLOCKED_ATTACK_PATTERNS,
];

export function getBlockedSecurityPatterns(
  contentSafety?: PolicyFile["content_safety"],
): NamedPattern[] {
  const configuredPatterns = [
    ...(contentSafety?.blocked_command_patterns ?? []),
    ...(contentSafety?.blocked_attack_patterns ?? []),
  ];

  return configuredPatterns.length > 0 ? configuredPatterns : DEFAULT_SECURITY_PATTERNS;
}

export class HeuristicFirewall implements ISemanticFirewall {
  private readonly blockedSecurityPatterns: Array<{ name: string; regex: RegExp }>;

  constructor(patterns: PiiPattern[] = DEFAULT_SECURITY_PATTERNS) {
    this.blockedSecurityPatterns = patterns.map((pattern) => ({
      name: pattern.name,
      regex: new RegExp(pattern.regex, "i"),
    }));
  }

  evaluate(request: ChatCompletionRequest): FirewallVerdict {
    const texts = request.messages
      .map((m) => m.content ?? "")
      .filter((c) => c.length > 0);

    const combined = texts.join(" ");

    for (const pattern of INJECTION_PATTERNS) {
      if (pattern.test(combined)) {
        return {
          allowed: false,
          reason: `Blocked by semantic firewall: matched injection pattern "${pattern.source}"`,
        };
      }
    }

    for (const pattern of this.blockedSecurityPatterns) {
      if (pattern.regex.test(combined)) {
        return {
          allowed: false,
          reason: `Blocked by semantic firewall: matched security pattern "${pattern.name}"`,
        };
      }
    }

    return { allowed: true };
  }
}
