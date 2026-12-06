# Security Policy

This repository is the **companion code for a book**. Every project here exists to
teach an architectural pattern in the smallest readable form. Several examples
deliberately demonstrate insecure or unhardened behaviour so the book can discuss
it. Please read the next section before reporting anything.

## Intentionally unhardened by design

These are teaching artefacts, not defects. They are documented as such in the
chapters and in each project's `README.md`:

- **`ch16-future-scalable-evolving/hybrid-agent` — `LocalSandbox`.** The default
  local execution mode runs model-generated commands on the host with **no
  isolation**. It exists to show why the Kubernetes path (`KubernetesSandbox`,
  which uses `execFile` with an argv array and an optional gVisor RuntimeClass)
  is the one you actually deploy. Never point `LocalSandbox` at untrusted input.
- **`ch15-governance/compliance-proxy` — committed dev TLS material.** The
  self-signed key and certificate under `tests/fixtures/tls/` are throwaway test
  fixtures generated for this repository. They protect nothing and must never be
  reused.
- **Guardrail demos are illustrative.** The heuristic firewall, the PII detector
  and the YAML policy engine in Chapter 15, and the validators elsewhere, are
  teaching-scale implementations. They are not a substitute for a reviewed
  security product.
- **Pinned dependency trees carry known advisories.** Every dependency is pinned
  to an exact version so the printed listings stay reproducible. `main` is
  deliberately frozen at the versions the book was written against, so
  `npm audit` will report transitive advisories there. That is expected — see
  *Supported versions* below.

## Supported versions

| Branch | What it is | Security updates |
| ------ | ---------- | ---------------- |
| `main` | The print baseline, frozen and read-only (tag `v1.0.0-print`). Matches the listings in the book. | No — `main` receives no code changes; the only commit after the print tag adds notices and automation files. |
| `updates` | Post-publication modernization on latest-stable dependencies. | Yes — every security fix and dependency upgrade lands here. |

Dependabot proposes same-major updates once a quarter, as one grouped pull request per ecosystem against `updates` (releases at least 7 days old).
Every Monday the full offline suite runs on `updates`; a failure opens an issue. No response times are promised.

If you are evaluating the dependency posture, or running an example anywhere
other than a local machine, use `updates`.

## Reporting a vulnerability

Please report privately through GitHub, not in a public issue:

**Security → Advisories → Report a vulnerability** on this repository
(<https://github.com/andreibesleaga/agentic-ai-architectures/security/advisories/new>).

Include the project folder, the branch, the commands to reproduce, and what an
attacker gains. You should get an acknowledgement within about a week; this is a
book companion maintained by one author, so please allow reasonable time.

### In scope

- Anything that lets example code harm a reader who follows the documented steps.
- Committed secrets or credentials (none should exist; the only `.env` files
  tracked are `.env.example` templates containing placeholders).
- A security-relevant claim in a `README.md` or `docs/PRODUCT.md` that is untrue
  of the code — a reader trusting a wrong claim is a real problem.

### Out of scope

- The intentionally unhardened items listed above.
- Advisories in `main`'s pinned transitive dependencies, unless reachable from a
  documented code path.
- Findings that require already having code execution on the reader's machine.

## Using these examples

Treat every project as a starting point for learning, not as production-ready
code. Before adapting anything here: supply your own secrets management, review
the trust boundary of any sandbox or tool-calling surface, and re-run dependency
resolution against current versions rather than the pinned ones.
