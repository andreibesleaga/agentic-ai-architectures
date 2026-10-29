# Compliance Proxy — Product Design

> Companion design summary for **Chapter 15** of *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript*. Self-contained: this is the single design doc for the example — the book chapter carries the teaching, the code carries the detail.

## 1. Summary

A standalone Node + Fastify reverse proxy that sits between AI agents and LLM providers, enforcing governance policies at the network layer. Six guard stages — JWT auth → sliding-window circuit breaker → semantic firewall → YAML policy engine → upstream forwarding → append-only hash-chained audit log. Hexagonal architecture (`src/{adapters, application, domain, infrastructure}`). If a request fails any gate, the proxy returns 403/503 locally and the upstream call is never opened.

## 2. Product requirements

- **Audience.** Platform / security teams operating multiple agents that talk to LLM providers and need centralised policy enforcement.
- **Problem.** Per-agent governance is unauditable and inconsistent; a network-layer policy boundary unifies enforcement, logging, and incident response across every agent.
- **Goals.** (a) policy enforcement as a proxy hop, not a library; (b) YAML-driven role / model / tool / PII / encryption rules; (c) tamper-evident audit; (d) OWASP LLM-Top-10 coverage (LLM01 / 02 / 06 / 10).
- **Non-goals.** Replacing the agent's own guardrails; SLO-grade availability beyond the breaker; full proxy feature parity with NGINX.
- **Acceptance criteria.** Every guard rejects locally before the upstream socket opens; the audit log is hash-chain-verifiable; `policies.yml` is loaded once at startup, so editing it requires a proxy restart to take effect; the full unit + integration suite passes (`npm test`).

## 3. Surfaces

- HTTP entry on port 8080 (`adapters/server.ts`).
- Six-stage guard pipeline (`application/request-pipeline.ts`).
- YAML policy engine (`infrastructure/yaml-policy-engine.ts`) loading `policies.yml` — model allowlist, per-role token limits, tool restrictions, PII blocking, encryption posture.
- Append-only JSONL audit log with a SHA-256 hash chain (`infrastructure/file-audit-logger.ts`); each entry records the agent, the action (`forwarded` / `blocked`), the reason and the policy violations.
- Configuration + the request/response contract: see the **Configuration** table in [`../README.md`](../README.md).

## 4. User Stories

1. *As a platform owner, I want one policy file for all agents so that I don't ship policy in every agent's code.*
   - Given an edited `policies.yml`, when the proxy is restarted, every subsequent request is gated against the new rules. (Policy is read once in the `YamlPolicyEngine` constructor; there is no hot reload.)

2. *As a security engineer, I want PII to never leave the perimeter so that prompt-injection can't exfiltrate secrets.*
   - Given a request body containing an SSN regex, when the firewall + policy engine run, the request returns 403 with `code: "pii-blocked"` and never reaches the upstream.

3. *As an auditor, I want a tamper-evident log so that I can prove what happened during an incident window.*
   - Given any request (allowed or blocked), when the audit logger appends, the new entry's `previousHash` matches the prior entry's content hash.

4. *As an SRE, I want failure cascades contained so that a flaky upstream doesn't burn token budget.*
   - Given the sliding-window breaker fires, when subsequent requests arrive within the cool-off window, they return 503 locally and the upstream is not opened.

## 5. Architecture

**Context.**

![Context](context.png)

**Runtime — six-stage pipeline.**

![Runtime](runtime.png)

**Components — hexagonal layers.**

![Components](components.png)

## 6. Implementation Map

| Chapter primitive (§) | Implementation |
|------------------------|-----------------|
| Six-stage pipeline (§15.3) | `src/application/request-pipeline.ts` |
| YAML policy engine (§15.4) | `src/infrastructure/yaml-policy-engine.ts` + `policies.yml` |
| Semantic firewall (§15.5, OWASP LLM01) | `src/infrastructure/heuristic-firewall.ts` |
| Sliding-window breaker (§15.5, OWASP LLM10) | `src/infrastructure/sliding-window-breaker.ts` |
| Hash-chained audit (§15.6) | `src/infrastructure/file-audit-logger.ts` |
| Encryption posture (§15.7) | `src/infrastructure/encryption-policy-validator.ts` |
| Role-based access (§15.4, OWASP LLM06) | `roles:` section of `policies.yml` |

## 7. Why it matters

The proxy is the **network-layer governance pattern** the rest of the book references whenever a chapter mentions "external policy enforcement" — Ch14's observable-agent and Ch16's hybrid-agent can both plug it in as a sidecar with zero code changes. The hexagonal layering keeps the policy engine, firewall, breaker, and audit logger independently substitutable. The OWASP-LLM-10 coverage is explicit: every guard names its OWASP entry in the audit record.

## 8. References

- Manuscript: Ch15 (§15.3 pipeline, §15.4 policy, §15.5 firewall + breaker, §15.6 audit, §15.7 encryption posture).
- Code: `src/{adapters,application,domain,infrastructure}/`; `tests/`; `policies.yml`.
- External: Fastify 5, Zod 3, js-yaml, uuid.
- Cross-chapter: Ch14 (sidecar with observable-agent), Ch16 (hybrid-agent sidecar), Ch17 (regulated-software framing).
