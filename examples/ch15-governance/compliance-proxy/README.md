# Compliance Proxy

Chapter 15 — a standalone Node + Fastify reverse proxy that sits between AI agents and LLM providers, enforcing governance policies at the network layer. If a request fails any gate, the proxy returns `401`, `403` or `503` locally and the upstream call is never opened.

## Product design

See [`docs/PRODUCT.md`](./docs/PRODUCT.md) for the unified PRD / SPEC / user stories / architecture for **compliance-proxy**.

![Screenshot](./docs/screenshot.png)

---

## What it does

```
Agent ─▶ localhost:8080 ─▶ [JWT → Circuit Breaker → Firewall → Policy → Audit → Proxy] ─▶ api.openai.com
```

Six guard stages: JWT auth, sliding-window circuit breaker, prompt-injection + blocked-pattern firewall, YAML policy engine (model allowlist · token limit · tool restrictions · PII blocking · encryption posture), an append-only JSONL audit log with a SHA-256 hash chain (written for every authenticated request, forwarded or blocked, before anything is sent upstream), then upstream forwarding with the real API key.

## Quick start

```bash
npm install
cp .env.example .env                          # set UPSTREAM_API_KEY + JWT_SECRET

npm test                                      # full unit + integration suite
npm run typecheck

npm run dev                                   # start the proxy
npm run generate-token                        # mint a test JWT

curl -X POST http://localhost:8080/v1/chat/completions \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"model":"gpt-4o","messages":[{"role":"user","content":"Hello"}]}'
```

## Configuration

| Variable | Required | Default | Description |
| -------- | -------- | ------- | ----------- |
| `UPSTREAM_API_KEY` | Yes | — | Real upstream API key (OpenAI etc.) |
| `JWT_SECRET` | Yes | — | JWT signing secret |
| `PORT` | No | 8080 | Listen port |
| `UPSTREAM_URL` | No | `https://api.openai.com` | Root or `/v1` base both accepted |
| `POLICY_FILE` | No | `./policies.yml` | YAML policy file path |
| `AUDIT_LOG_FILE` | No | `./audit.jsonl` | Audit log file path |
| `AGENT_TLS_TERMINATED` | No | `false` | Attest ingress is HTTPS / mTLS |
| `AUDIT_LOG_ENCRYPTED_AT_REST` | No | `false` | Attest audit log sits on encrypted storage |
| `TLS_KEY_FILE` / `TLS_CERT_FILE` | No | — | Enable native HTTPS listener |
| `CIRCUIT_BREAKER_THRESHOLD` | No | 10 | Failures to trip the breaker |
| `CIRCUIT_BREAKER_WINDOW_MS` | No | 60000 | Breaker window |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS` | No | 60 / 60000 | Per-agent rate limit |

## Security features

- JWT auth with role-based access control + ephemeral-identity scoped claims.
- Prompt injection + takeover detection (OWASP GenAI 2025 aligned).
- Blocked patterns: destructive SQL, credential exfiltration, SSRF metadata pivots, system-prompt leakage, local-secret-file access.
- Encryption posture: HTTPS upstream enforcement, TLS ingress attestation, encrypted-audit-storage attestation, optional native HTTPS listener via `TLS_KEY_FILE` / `TLS_CERT_FILE`.
- PII detection (email, SSN, phone, credit card; extensible via YAML).
- Sliding-window circuit breaker (adapted from Ch 9 kaiban-distributed) with auto-recovery.
- Per-agent rate limiting via JWT `sub` claim; 1 MB request-body cap.
- Helmet security headers, CORS off by default, error sanitisation.
- Tamper-evident audit log: append-only JSONL + SHA-256 hash chain; created with `0600` permissions.

## Optional HTTPS listener

The example stays on plain HTTP by default for local simplicity. To enable a native HTTPS listener:

```bash
npm run generate-dev-cert                                # uses openssl, writes ./certs/
TLS_KEY_FILE=./certs/dev-key.pem TLS_CERT_FILE=./certs/dev-cert.pem npm run dev
```

When the native HTTPS listener is on, the encryption-posture validator treats inbound agent transport as protected even if `AGENT_TLS_TERMINATED=false`.

## How it maps to Chapter 15

| Concept | Implementation |
| ------- | -------------- |
| Ephemeral identity | JWT tokens with scoped claims |
| Network-layer policy-as-code | YAML engine (OPA-style) |
| EU AI Act transparency | `X-AI-Provider`, `X-AI-Model`, `X-AI-Generated` headers |
| EU AI Act audit trail (Art. 12) | Append-only JSONL + SHA-256 hash chain |
| Prompt-injection defence (OWASP LLM01) | Heuristic semantic firewall |
| Excessive-agency prevention (OWASP LLM06) | Role-based tool + model restrictions |
| Agentic Drift brake | Local `403`/`503` before any upstream call |
| Encryption controls | HTTPS upstream + ingress + at-rest attestation |

The hash chain is unkeyed: it shows edits only if the latest hash is also stored somewhere else; it supports, but does not by itself meet, Article 12 record-keeping.

When a request sets no `max_tokens`, the proxy sets it to the role's limit before forwarding.

## Project structure

```
src/
├── index.ts                       # composition root
├── config.ts                      # Zod-validated env config
├── domain/                        # pure types + interfaces
├── application/request-pipeline.ts# guard chain orchestration
├── infrastructure/                # firewall · breaker · policy · audit · PII
└── adapters/                      # Fastify server + upstream proxy handler
tests/
├── unit/                          # unit coverage per component
└── integration/                   # E2E HTTP + HTTPS runtime
docs/PRODUCT.md                    # unified product/design summary
```

## License

MIT.
