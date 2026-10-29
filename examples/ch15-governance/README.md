# Chapter 15 — Security, Governance & Compliance

Notes for Chapter 15 of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*.

When an agent can call an LLM, it can also leak a secret, exfiltrate credentials, or run `rm -rf /` if a prompt injection convinces it. This folder is a **compliance proxy** that sits between your agents and the upstream LLM and blocks bad requests at the network layer — so the agent can't even reach the upstream API if a gate rejects.

## Examples

| Project | What it shows |
| ------- | ------------- |
| [`compliance-proxy/`](./compliance-proxy/) | Node + Fastify reverse proxy with six guard stages (JWT auth → circuit breaker → semantic firewall → policy engine → audit log → upstream proxy) |

## compliance-proxy

Agents call `localhost:8080/v1/chat/completions` instead of `api.openai.com` directly. Every request runs through a six-stage guard chain:

| # | Stage | What it does |
| - | ----- | ------------ |
| 1 | **JWT Authentication** | Verifies agent identity; extracts role / model / tool claims |
| 2 | **Circuit Breaker** | Sliding-window protection against upstream cascading failures (adapted from Ch 9) |
| 3 | **Semantic Firewall** | Detects prompt injection + blocked patterns: jailbreaks, `rm -rf /`, `curl|sh`, destructive SQL, secret exfiltration, SSRF metadata pivots |
| 4 | **Policy Engine** | Evaluates YAML rules: model allowlists, token limits, tool restrictions, PII blocking, encryption posture |
| 5 | **Audit Logger** | Append-only JSONL with a SHA-256 hash chain (EU AI Act Article 12) — written *before* the request leaves the process |
| 6 | **Upstream Proxy** | Forwards to OpenAI with the real API key |

If any gate rejects, the proxy returns a local `401` (missing or invalid JWT), `403` (firewall or policy) or `503` (breaker open) and the upstream connection is never opened. Every request that passes JWT authentication — forwarded or blocked — is audit-logged.

```bash
cd compliance-proxy
npm install
cp .env.example .env                 # set UPSTREAM_API_KEY + JWT_SECRET
npm test                             # full unit + integration suite, no external deps

npm run dev                          # start the proxy
npm run generate-token               # mint a test JWT

curl -X POST http://localhost:8080/v1/chat/completions \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"model":"gpt-4o","messages":[{"role":"user","content":"Hello"}]}'
```

## Coverage

- **Policy-as-code** — YAML rules per role (model allowlist, token ceiling, tool restrictions).
- **EU AI Act compliance** - transparency headers (`X-AI-Provider`, `X-AI-Model`, `X-AI-Generated`), and mandatory audit logging (Art. 12).
- **PII detection** — configurable regex patterns (email, SSN, phone, credit card).
- **Tamper-evident audit trail** — append-only JSONL + cryptographic hash chain.
- **Security hardening** — Helmet headers, CORS, rate limiting, body-size limits, error sanitisation.
- **OWASP-aligned blocks** — prompt takeover, destructive SQL, credential exfiltration, SSRF, local-secret access.
- **Encryption posture** — HTTPS upstream enforcement + ingress + encrypted-audit-storage attestation; optional native HTTPS listener when PEM cert files are configured.

## Deeper docs (in the sub-folder)

| File | What's in it |
| ---- | ------------ |
| [`compliance-proxy/README.md`](compliance-proxy/README.md) | Full setup, config, usage |
| [`compliance-proxy/docs/PRODUCT.md`](compliance-proxy/docs/PRODUCT.md) | Unified product/design summary — requirements, surfaces, architecture |
