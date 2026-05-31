import { z } from "zod";

const configSchema = z.object({
  port: z.coerce.number().int().min(1).default(8080),
  upstreamUrl: z.string().url().default("https://api.openai.com"),
  upstreamApiKey: z.string().min(1, "UPSTREAM_API_KEY is required"),
  jwtSecret: z.string().min(1, "JWT_SECRET is required"),
  policyFile: z.string().default("./policies.yml"),
  auditLogFile: z.string().default("./audit.jsonl"),
  agentTlsTerminated: z.coerce.boolean().default(false),
  auditLogEncryptedAtRest: z.coerce.boolean().default(false),
  tlsKeyFile: z.string().optional(),
  tlsCertFile: z.string().optional(),
  circuitBreakerThreshold: z.coerce.number().int().min(1).default(10),
  circuitBreakerWindowMs: z.coerce.number().int().min(1000).default(60_000),
  rateLimitMax: z.coerce.number().int().min(1).default(60),
  rateLimitWindowMs: z.coerce.number().int().min(1000).default(60_000),
}).superRefine((value, ctx) => {
  const hasTlsKey = typeof value.tlsKeyFile === "string" && value.tlsKeyFile.length > 0;
  const hasTlsCert = typeof value.tlsCertFile === "string" && value.tlsCertFile.length > 0;

  if (hasTlsKey !== hasTlsCert) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "TLS_KEY_FILE and TLS_CERT_FILE must be set together",
      path: hasTlsKey ? ["tlsCertFile"] : ["tlsKeyFile"],
    });
  }
});

export type Config = z.infer<typeof configSchema>;

export function hasDirectTlsListener(config: Config): boolean {
  return Boolean(config.tlsKeyFile && config.tlsCertFile);
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  return configSchema.parse({
    port: env.PORT,
    upstreamUrl: env.UPSTREAM_URL,
    upstreamApiKey: env.UPSTREAM_API_KEY,
    jwtSecret: env.JWT_SECRET,
    policyFile: env.POLICY_FILE,
    auditLogFile: env.AUDIT_LOG_FILE,
    agentTlsTerminated: env.AGENT_TLS_TERMINATED,
    auditLogEncryptedAtRest: env.AUDIT_LOG_ENCRYPTED_AT_REST,
    tlsKeyFile: env.TLS_KEY_FILE,
    tlsCertFile: env.TLS_CERT_FILE,
    circuitBreakerThreshold: env.CIRCUIT_BREAKER_THRESHOLD,
    circuitBreakerWindowMs: env.CIRCUIT_BREAKER_WINDOW_MS,
    rateLimitMax: env.RATE_LIMIT_MAX,
    rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MS,
  });
}
