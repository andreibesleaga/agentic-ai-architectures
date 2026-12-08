# Agentic AI Architectures

> **This branch (`main`) is the code exactly as printed in the book** (tag `v1.0.0-print`). It is frozen: its dependency versions are the printed ones and are not updated.
> For the same examples with patched, current dependencies use the `updates` branch: `git clone -b updates https://github.com/andreibesleaga/agentic-ai-architectures.git`, or `git switch updates` in an existing clone.
> **Live mode:** OpenRouter retired two model names the book prints, `google/gemini-2.5-flash` and `google/gemini-2.5-pro`, in December 2026. On this branch set `OPENROUTER_MODEL` (and its `_SMALL`, `_FRONTIER` and `_PRIMARY` variants) to a model OpenRouter serves, for example `'~google/gemini-flash-latest'`; the `updates` branch does this by default. Offline mode needs no model.
> **Firecrawl:** Firecrawl's v1 API ends on 10 December 2026. The printed versions on this branch call it (`@mendable/firecrawl-js` 1.29.3 in ch01 `enterprise-risk-auditor`, `@kaibanjs/tools` 0.8.0 in ch08 `multi-agent-etl`), so the live Firecrawl call of those two examples fails here after that date; the `updates` branch calls the v2 API.
> Found a difference from the book? Open an issue. Security: see [SECURITY.md](SECURITY.md).

> **📘 This repository accompanies the Wiley book: [*Agentic AI Architectures*](https://agenticaiarchitectures.com) (2026).**
> While the printed text aligns with stable core design patterns, JS/TS ecosystem upgrades
> are tracked on the `updates` branch. Every dependency in this `main` branch is **locked to an exact version**
> so the code clones, compiles, and runs exactly as it was tested for print.
>
> Check the [`updates`](https://github.com/andreibesleaga/agentic-ai-architectures/tree/updates)
> branch for any updates, and [author's GitHub](https://github.com/andreibesleaga)
> for any other related projects, software, versions.
>
> Experimental translated versions of this repository examples, in **PHP & Python**, at:
> [`agentic-ai-php`](https://github.com/andreibesleaga/agentic-ai-php) and
> [`agentic-ai-python`](https://github.com/andreibesleaga/agentic-ai-python), and other
> agentic AI resources at: [Awesome Agentic AI JS/TS](https://github.com/andreibesleaga/awesome-agentic-ai-js) and [Awesome AI PHP](https://github.com/andreibesleaga/awesome-ai-php).


## Multi-Agent System Patterns with TypeScript

Public supporting code for the book *Agentic AI Architectures: Multi-Agent System Patterns with TypeScript* by Andrei N. Besleaga.

Every example sits in its own folder under [`examples/`](./examples/), keyed to the chapter it accompanies. Each chapter has a README that explains what the example teaches and how to run it; theory chapters (3, 10) carry a pattern dictionary or methodology README that summarises the chapter and points to related runnables in adjacent chapters. Chapter 17 pairs a theory README with the runnable `AgenticMedicalImagingHelper` project.

## Quick map

| Ch | Folder | Runnable | Stack / runtime |
| -- | ------ | -------- | --------------- |
| 1  | [`ch01-landscape`](examples/ch01-landscape/) | 3 sub-projects: `eco-pharma-redesigner`, `enterprise-risk-auditor`, `customer-support` | Bun + Vercel AI SDK · Next.js 15 + LangGraph.js · pnpm |
| 2  | [`ch02-environment`](examples/ch02-environment/) | Top-level pnpm + Turborepo workspace | Dev Container · Ollama · Continue YAML config |
| 3  | [`ch03-agentic-patterns`](examples/ch03-agentic-patterns/) | Theory + `patterns-sampler` (8 pattern demos) | README + Bun + `openai` via OpenRouter |
| 4  | [`ch04-agentic-shift`](examples/ch04-agentic-shift/) | `research-loop` | Node + tsx + Anthropic SDK |
| 5  | [`ch05-agentic-data`](examples/ch05-agentic-data/) | `memory-data` | Node + tsx + vitest + Vercel AI SDK + Zod + Valibot |
| 6  | [`ch06-memory-patterns`](examples/ch06-memory-patterns/) | `experience-buffer` | Bun + Zod (SumTree + JSON persistence) |
| 7  | [`ch07-reasoning-decision-patterns`](examples/ch07-reasoning-decision-patterns/) | `validation-reasoning-loop` | Bun + Zod (vendored copy of Ch 6 buffer) + optional OpenRouter |
| 8  | [`ch08-kanban-pattern`](examples/ch08-kanban-pattern/) | `multi-agent-etl` | KaibanJS playground + Node + tsx CLI variant |
| 9  | [`ch09-distributed-actor-model`](examples/ch09-distributed-actor-model/) | `kaiban-distributed` (Global Research Swarm) | Node + Redis + BullMQ + Docker Compose + Kubernetes |
| 10 | [`ch10-team-archetypes`](examples/ch10-team-archetypes/) | Theory + `archetype-arena` (4 topologies + metrics compare) | README + Bun + `openai` via OpenRouter |
| 11 | [`ch11-a2a-protocol`](examples/ch11-a2a-protocol/) | `concierge-vendor` | Node stdlib only (`node:http` + native `fetch`) |
| 12 | [`ch12-mcp-protocol`](examples/ch12-mcp-protocol/) | `enterprise-telemetry` | Bun + `@modelcontextprotocol/sdk` |
| 13 | [`ch13-advanced-agentic`](examples/ch13-advanced-agentic/) | `personal-agent` | Bun + Anthropic SDK + MCP filesystem + grammY (Telegram + CLI channels) |
| 14 | [`ch14-observability-testing-economics`](examples/ch14-observability-testing-economics/) | `observable-agent` | Bun + OpenRouter + OpenTelemetry (ReAct + OTel + hard guardrails + circuit breaker + verifier) |
| 15 | [`ch15-governance`](examples/ch15-governance/) | `compliance-proxy` | Node + Fastify + JWT + YAML policy engine |
| 16 | [`ch16-future-scalable-evolving`](examples/ch16-future-scalable-evolving/) | `hybrid-agent` | Bun + OpenRouter + Docker + kind + kubectl (three-tier tests: offline / live API / full E2E) |
| 17 | [`ch17-ethics-alignment-sustainability`](examples/ch17-ethics-alignment-sustainability/) | `AgenticMedicalImagingHelper` | Node ≥22 + LangGraph.js 1.x + Google Gemini Vision + sharp + Jest |

## Three runtime styles — why the mix

Different chapters teach different stacks on purpose. You don't need every toolchain to read the book; pick the chapter you care about and use what its README asks for.

- **Bun** (Chs 1 eco-pharma-redesigner, 3, 6, 7, 10, 12, 13, 14, 16) — native TypeScript, built-in test runner, zero build step. Used for the smallest, most-recent examples.
- **Node + npm** (Chs 1 enterprise-risk-auditor, 4, 5, 8, 9, 11, 15, 17) — wider familiarity, more existing tooling. Used where third-party SDKs, Next.js or vitest/Jest are central; `tsx` is added wherever a CLI entrypoint runs TypeScript directly.
- **pnpm + Turborepo workspace** (Chs 1 customer-support, 2) — used where the chapter demonstrates a real monorepo / production deploy shape.

## Conventions across the folders

- Every example folder has its own `README.md` with how-to-run + tests; chapter-level READMEs are short pointers.
- Theory chapters (3, 10) keep a longer pattern-dictionary style README — those *are* the deliverable.
- Tests live next to source under each example. Where applicable, an `OPENROUTER_API_KEY` is optional with a deterministic offline fallback so CI tests stay green without an API key.
- Cross-chapter composition is shown by vendoring — e.g. Ch 7's loop copies the Ch 6 experience-buffer code into its own `src/buffer.ts` (byte-identical to `ch06-memory-patterns/experience-buffer/src/buffer.ts`) so each example stays self-contained rather than wired as a workspace dependency.

## Status

The repository is the active companion code for the book. Every chapter ships at least one runnable example with its own PRODUCT.md product-design map: chapters 3 and 10 pair condensed theory READMEs with minimal zero-framework samplers (`patterns-sampler`, `archetype-arena` — offline-deterministic by default, live via OpenRouter), and Chapter 17 ships its theory README plus the runnable `AgenticMedicalImagingHelper` project. [Kaiban Distributed](https://github.com/andreibesleaga/kaiban-distributed) and [Agentic Medical Imaging Helper](https://github.com/andreibesleaga/AgenticMedicalImagingHelper) are maintained as individual separate projects and updated with other latest versions, besides these book examples.

## Verified build baseline

Every example was last installed from a clean tree and verified on the toolchain below. Every dependency is locked to an exact version (no `^`/`~`) and each project commits exactly one lockfile, so a clone reproduces this baseline. Use a matching or newer runtime; node-using projects carry a `.nvmrc`.

| Tool | Version tested | Notes |
| ---- | -------------- | ----- |
| Node.js | 24.13.0 | LTS ≥ 20 is the floor; eight projects require ≥ 22 (see each `engines`); `customer-support` pins Node 22 for prebuilt `better-sqlite3` |
| Bun | 1.3.7 | Chapters 1 (eco-pharma), 3, 6, 7, 10, 12, 13, 14, 16 |
| pnpm | 10.33 | Chapter 1 (customer-support) and Chapter 2 workspaces |
| TypeScript | 5.9.3 | Exact-pinned on every project that declares it (print-locked baseline); `eco-pharma-redesigner` declares none and relies on Bun's native TypeScript. TS 7 adoption lives on the [`updates`](https://github.com/andreibesleaga/agentic-ai-architectures/tree/updates) branch, which runs 7.0.2 on 14 of the 19 projects — the other 5 stay on 5.9.3 because Next.js's embedded checker, `typescript-eslint` and `ts-jest` still cap it. `main` stays on 5.9.3 so the printed listings stay reproducible |

_Last full audit: 2026-07-24 — all unit/integration suites pass offline from clean `npm ci`/frozen installs (19 projects, ~1,200 tests, incl. the ch03/ch10 samplers verified offline and live against OpenRouter). Chapter 9 Docker E2E (Redis/Kafka/security) last verified green 2026-05-22._

## Branches and tags

- `main` (this branch) — the code as printed in the book; locked.
- `v1.0.0-print` — the exact printed commit (`0b311cc`).
- `v1.0.0` — `main` at the public release of 1 Dec 2026: the printed code plus notices and automation files, no code change.
- `v0.1` and `v0.2` — earlier pre-print snapshots, mentioned in the publisher's companion-code text.
- `updates` — patched, current code and errata.

## Notes on this code vs. the printed listings

[KNOWN-DIFFERENCES.md](./KNOWN-DIFFERENCES.md) covers the few places where a printed listing is an
excerpt of something larger (the Chapter 11 status envelope, exact-pinned dependency versions,
trimmed infrastructure manifests) plus per-example scope notes — so none of them look like bugs.

## Contributing & security

`main` is print-locked — pull requests belong on the [`updates`](https://github.com/andreibesleaga/agentic-ai-architectures/tree/updates) branch. See [CONTRIBUTING.md](./CONTRIBUTING.md) for the branch policy and what a good change looks like.

`main` receives no code changes; fixes land on `updates`. Dependabot opens a weekly grouped pull request against `updates` (same major version only, releases at least 7 days old). Every Monday the full offline suite runs on `updates`; a failure opens an issue.

Some examples are **intentionally unhardened** so the book can discuss why (most notably `hybrid-agent`'s `LocalSandbox`, which runs commands with no isolation). [SECURITY.md](./SECURITY.md) lists them and explains how to report a genuine vulnerability privately.

## Citation

If you cite this work, please cite the book — [CITATION.cff](./CITATION.cff) has the metadata.

## License

MIT — see [LICENSE](./LICENSE). Two sub-projects are GPL-3.0 and ship their own LICENSE, which governs the code in their folder: `examples/ch09-distributed-actor-model/kaiban-distributed/` and `examples/ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/`.
