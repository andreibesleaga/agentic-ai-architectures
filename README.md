# Agentic AI Architectures — `updates` branch

> **📘 Companion code for the Wiley book *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript* (Andrei N. Besleaga, Wiley, First Edition).**
>
> **You are on the `updates` branch.** This branch tracks the ecosystem forward: latest-stable
> dependencies, TypeScript 7 (where the toolchain supports it), and a Node 24 LTS baseline. It keeps
> the *same examples and patterns as the book* — only the dependency versions and a few quality fixes
> differ. For code that matches the **printed book exactly**, use the
> [`main`](https://github.com/andreibesleaga/agentic-ai-architectures/tree/main) branch (tag `v1.0.0-print`).
>
> See [What differs from `main`](#what-differs-from-main) below and [`CHANGELOG.md`](./CHANGELOG.md) for the full change list.
>
> Experimental translated versions of this repository examples, in **PHP & Python**, at:
> [`agentic-ai-php`](https://github.com/andreibesleaga/agentic-ai-php) and
> [`agentic-ai-python`](https://github.com/andreibesleaga/agentic-ai-python), and other
> agentic AI resources at: [Awesome Agentic AI JS/TS](https://github.com/andreibesleaga/awesome-agentic-ai-js) and [Awesome AI PHP](https://github.com/andreibesleaga/awesome-ai-php).

Public supporting code for the book. Every example lives in its own folder under [`examples/`](./examples/), keyed to the chapter it accompanies. Each chapter has a README explaining what the example teaches and how to run it.

## Quick map

| Ch | Folder | Runnable | Stack / runtime |
| -- | ------ | -------- | --------------- |
| 1  | [`ch01-landscape`](examples/ch01-landscape/) | 3 sub-projects: `eco-pharma-redesigner`, `enterprise-risk-auditor`, `customer-support` | Bun + Vercel AI SDK · Next.js + LangGraph.js · pnpm + Turborepo |
| 2  | [`ch02-environment`](examples/ch02-environment/) | Top-level pnpm + Turborepo workspace | Dev Container · Ollama · Continue YAML config |
| 3  | [`ch03-agentic-patterns`](examples/ch03-agentic-patterns/) | Theory + `patterns-sampler` (8 pattern demos) | README + Bun + `openai` via OpenRouter |
| 4  | [`ch04-agentic-shift`](examples/ch04-agentic-shift/) | `research-loop` | Node + tsx + Anthropic SDK |
| 5  | [`ch05-agentic-data`](examples/ch05-agentic-data/) | `memory-data` | Node + tsx + vitest + Vercel AI SDK + Zod + Valibot |
| 6  | [`ch06-memory-patterns`](examples/ch06-memory-patterns/) | `experience-buffer` | Bun + Zod (SumTree + JSON persistence) |
| 7  | [`ch07-reasoning-decision-patterns`](examples/ch07-reasoning-decision-patterns/) | `validation-reasoning-loop` | Bun + Zod (vendored copy of the Ch 6 buffer) + optional OpenRouter |
| 8  | [`ch08-kanban-pattern`](examples/ch08-kanban-pattern/) | `multi-agent-etl` | KaibanJS playground + Node + tsx CLI variant |
| 9  | [`ch09-distributed-actor-model`](examples/ch09-distributed-actor-model/) | `kaiban-distributed` (Global Research Swarm) | Node + Redis + BullMQ + Kafka + Docker Compose + Kubernetes |
| 10 | [`ch10-team-archetypes`](examples/ch10-team-archetypes/) | Theory + `archetype-arena` (4 topologies + metrics compare) | README + Bun + `openai` via OpenRouter |
| 11 | [`ch11-a2a-protocol`](examples/ch11-a2a-protocol/) | `concierge-vendor` | Node stdlib only (`node:http` + native `fetch`) |
| 12 | [`ch12-mcp-protocol`](examples/ch12-mcp-protocol/) | `enterprise-telemetry` | Bun + `@modelcontextprotocol/sdk` |
| 13 | [`ch13-advanced-agentic`](examples/ch13-advanced-agentic/) | `personal-agent` | Bun + Anthropic SDK + MCP filesystem + grammY (Telegram + CLI channels) |
| 14 | [`ch14-observability-testing-economics`](examples/ch14-observability-testing-economics/) | `observable-agent` | Bun + OpenRouter + OpenTelemetry (ReAct + OTel + guardrails + circuit breaker + verifier) |
| 15 | [`ch15-governance`](examples/ch15-governance/) | `compliance-proxy` | Node + Fastify + JWT + YAML policy engine |
| 16 | [`ch16-future-scalable-evolving`](examples/ch16-future-scalable-evolving/) | `hybrid-agent` | Bun + OpenRouter + Docker + kind + kubectl (three-tier tests: offline / live API / full E2E) |
| 17 | [`ch17-ethics-alignment-sustainability`](examples/ch17-ethics-alignment-sustainability/) | Theory + `AgenticMedicalImagingHelper` | README + LangGraph.js + Gemini Vision |

## Runtime styles — why the mix

Different chapters teach different stacks on purpose. You don't need every toolchain; pick the chapter you care about and use what its README asks for.

- **Bun** (Chs 1 eco-pharma, 3, 6, 7, 10, 12, 13, 14, 16) — native TypeScript, built-in test runner, zero build step.
- **Node + tsx / vitest** (Chs 4, 5, 8, 9, 11, 15, 17) — wider familiarity; used where third-party SDKs or vitest are central.
- **pnpm + Turborepo workspace** (Chs 1 customer-support, 2) — used where the chapter demonstrates a real monorepo / production deploy shape.

## Conventions across the folders

- Every example folder has its own `README.md` (how to run + tests) and a `docs/PRODUCT.md` product-design map.
- Theory chapters (3, 10, 17) pair a condensed pattern-dictionary README with a minimal runnable sampler / bonus project.
- Tests live next to source. Where applicable an API key is optional with a deterministic offline fallback, so the default suites stay green with no key.
- Cross-chapter composition is shown by **vendoring** — e.g. Ch 7 keeps a byte-identical copy of the Ch 6 experience buffer in its own `src/buffer.ts`, so each example stays self-contained.

## What differs from `main`

`main` is the **print-locked** companion code (tag `v1.0.0-print`): the exact dependency versions the book was written and tested against (TypeScript 5.9.3), plus only the high/critical security & correctness fixes from the July 2026 audit. `updates` (this branch) carries the full forward-port. Nothing here changes the book's teaching content — same chapters, same examples, same patterns.

| | `main` (tag `v1.0.0-print`) | `updates` (this branch) |
| --- | --- | --- |
| **Dependencies** | Exact as-printed pins | Latest-stable (Next 16, AI SDK v7, LangGraph.js 1.x, zod 4, MCP SDK, `@google/genai`, Fastify, better-sqlite3 13, …) |
| **TypeScript** | 5.9.3 everywhere | **7.0.2** on 14 projects; **5.9.3** on 5 whose toolchains don't yet support TS 7 (ch01 customer-support & risk-auditor — Next's embedded checker; ch02 & ch09 — `typescript-eslint` caps `<6.1.0`; ch17 — `ts-jest` caps `<6`) |
| **Node baseline** | ≥ 20 | Node 24 LTS; `engines` ≥ 22 across all projects |
| **Security advisories** | Critical/high fixed (incl. the Next.js RCE) | Dependencies are refreshed within their major versions by a quarterly Dependabot pull request; advisories that need a major version jump are listed in `CHANGELOG.md` under "Known residual items" |
| **Extra runnables** | ch3/ch10 theory + samplers, in-code pattern schemas | Same, on the modernized stack |
| **Book fidelity** | Matches the printed listings | Same examples; a handful of one-line listing deltas (e.g. zod 4 `z.record(key, value)`) noted in [`CHANGELOG.md`](./CHANGELOG.md) |

Full details: [`CHANGELOG.md`](./CHANGELOG.md).

## Branches and tags

- `main` — the code as printed in the book; locked.
- `v1.0.0-print` — the exact printed commit (`0b311cc`).
- `v1.0.0` — `main` at the public release of 1 Dec 2026: the printed code plus notices and automation files, no code change.
- `v0.1` and `v0.2` — earlier pre-print snapshots, mentioned in the publisher's companion-code text.
- `updates` (this branch) — patched, current code and errata.

## Verified build baseline

Every example was installed from a clean tree and verified on the toolchain below. Each project commits exactly one lockfile, so a clone reproduces this baseline. Use a matching or newer runtime; node-using projects carry a `.nvmrc`.

| Tool | Version tested | Notes |
| ---- | -------------- | ----- |
| Node.js | 24.18.0 | LTS; `engines` require ≥ 22 across all projects; `.nvmrc` pins 24 |
| Bun | 1.3.14 | Chapters 1 (eco-pharma), 3, 6, 7, 10, 12, 13, 14, 16 |
| pnpm | 10.34 | Chapters 1 (customer-support) and 2 workspaces |
| TypeScript | 7.0.2 (14 projects) / 5.9.3 (5) | See [What differs from `main`](#what-differs-from-main) for the five-project split and why |

_Last full verification: 2026-12-06 — all 19 runnable projects pass their offline suites keyless from clean installs under Node 24 in CI (1,211 tests in the 2026-10-30 count, incl. Chapter 9's 751 at 100% coverage); the same day the LLM scenarios were exercised live against real provider keys (see [`UPDATES.md`](./UPDATES.md)). Chapter 9 Docker E2E (Redis/Kafka/security) last verified green 2026-05-22._

## Notes on this code vs. the printed listings

[KNOWN-DIFFERENCES.md](./KNOWN-DIFFERENCES.md) covers the few places where a printed listing is an
excerpt of something larger (the Chapter 11 status envelope, exact-pinned dependency versions,
trimmed infrastructure manifests) plus per-example scope notes — so none of them look like bugs.

- [Failure modes](docs/FAILURE-MODES.md): what each example does when a call, an output or an input fails, and the test that shows it.

## Contributing & security

`main` is print-locked — pull requests belong on the [`updates`](https://github.com/andreibesleaga/agentic-ai-architectures/tree/updates) branch. See [CONTRIBUTING.md](./CONTRIBUTING.md) for the branch policy and what a good change looks like.

Dependabot proposes same-major updates once a quarter, as one grouped pull request per ecosystem against `updates` (releases at least 7 days old). Every Monday the full offline suite runs on `updates`; a failure opens an issue.

Some examples are **intentionally unhardened** so the book can discuss why (most notably `hybrid-agent`'s `LocalSandbox`, which runs commands with no isolation). [SECURITY.md](./SECURITY.md) lists them and explains how to report a genuine vulnerability privately.

## Citation

If you cite this work, please cite the book — [CITATION.cff](./CITATION.cff) has the metadata. The code itself is archived on Zenodo: all versions [10.5281/zenodo.24710180](https://doi.org/10.5281/zenodo.24710180), release `v1.0.0` [10.5281/zenodo.24710181](https://doi.org/10.5281/zenodo.24710181).

## License

MIT — see [LICENSE](./LICENSE). Two sub-projects are GPL-3.0 and ship their own LICENSE, which governs the code in their folder: `examples/ch09-distributed-actor-model/kaiban-distributed/` and `examples/ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/`.

## Using these examples beyond learning

These examples are teaching code for the book, not a product. Whoever uses an example in a service is its deployer under the EU AI Act; whoever places it on the market or puts it into service under their own name is also its provider (Article 3(3) and 3(4)). Article 50 (in force since 2 August 2026) means telling people they are talking to an AI system and marking generated content. Article 4 is AI literacy. Use no real personal data (GDPR). The security notes are in [SECURITY.md](./SECURITY.md) and the failure behaviours in [docs/FAILURE-MODES.md](./docs/FAILURE-MODES.md). This is not legal advice.
