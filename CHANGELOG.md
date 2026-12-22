# Changelog — `updates` branch

All notable changes on the `updates` branch relative to the print-locked `main` branch (tag `v1.0.0-print`).
This branch keeps the book's examples and patterns intact; it forward-ports dependencies, keeps
TypeScript 5.9.3, and applies the July 2026 audit fixes. The book text is
unaffected except for the minimal deltas recorded in this changelog.

The format is loosely based on [Keep a Changelog](https://keepachangelog.com/). Dates are ISO-8601.

## [updates] — 2026-12-22

### Changed

- TypeScript goes back from 7.0.2 to 5.9.3 in the 14 projects that had moved in July 2026, so all 19
  projects now use the version the book was written with. Only the version pin and the lock files change.

## [updates] — 2026-12-11

### Security

- Same-major dependency updates; no example code changed. Dependabot's two grouped updates (bun: 7
  packages in 9 projects; npm and pnpm: 28 packages in 11 projects) include `cross-spawn` 7.0.6 → 7.1.2.
  In ch01 `customer-support` the `pnpm.overrides` entry for `next` follows the update (16.4.6 → 16.5.0).
- Lock files only: ch01 `customer-support` drops its last `cross-spawn` 7.0.6 copy and moves `vite`
  8.1.5 → 8.1.7; ch02 moves `vite` 8.1.5 → 8.1.7; ch09 `kaiban-distributed` and ch17
  `AgenticMedicalImagingHelper` move `minimatch` 11.0.9 → 11.0.10.
- Not changed, because the fixed version is outside the range the parent package asks for: `ws` 8.21.3
  under `engine.io-client` 6.6.8 (ch09), and the OpenTelemetry packages pinned by
  `@opentelemetry/sdk-node` 0.213.0 (ch09) and 0.203.0 (ch14). They move with a release of the parent.

## [updates] — 2026-12-08

### Fixed

- ch08 `multi-agent-etl`: the spreadsheet tool calls Firecrawl's v2 API. Firecrawl's v1 API ends on
  10 December 2026 (HTTP 410 afterwards), and `@kaibanjs/tools` 0.8.0, the newest release, still calls
  v1. `src/firecrawl-v2.ts` is the same tool with the v2 address, and `src/index.ts` imports it. v2 takes
  the same request and returns the same reply. `playground_code.js` is unchanged: the hosted playground
  uses its own copy of the tool. No dependency moved. Recorded in `KNOWN-DIFFERENCES.md`.

ch01 `enterprise-risk-auditor` already calls v2 through `@mendable/firecrawl-js` 4.54.0.

## [updates] — 2026-12-06

### Fixed

- OpenRouter defaults are rolling aliases (`~google/gemini-flash-latest`, `~google/gemini-pro-latest`,
  `~anthropic/claude-haiku-latest`, `~openai/gpt-mini-latest`) in ch03, ch07, ch10, ch11, ch12, ch14 and
  ch16: OpenRouter stopped serving `google/gemini-2.5-flash` and `google/gemini-2.5-pro`. Code, `.env.example`
  and documents changed; no dependency moved.
- ch03 `patterns-sampler`: reply budget 1024 → 4096 tokens, so a reasoning model does not return an empty reply.
- ch05 `memory-data`: `src/llm.ts` passes `strictJsonSchema: false` so the provider accepts the printed schema.
- ch08 `multi-agent-etl`: Node build of the tools package selected explicitly; the extraction task names the
  invoice path; the script waits for the final workflow state after the automatic approval. One-line listing
  deltas, recorded in `KNOWN-DIFFERENCES.md`.

### Changed

- Dependabot proposes same-major updates once a quarter (was weekly). The Monday run of the offline suite stays.
- README and `CITATION.cff` carry the Zenodo DOI of the companion code.

Details: [`UPDATES.md`](./UPDATES.md).

## [updates] — 2026-12-01

### Security — dependency refresh within the same major versions

All 21 lockfiles (10 npm, 2 pnpm, 9 bun) were refreshed on 26 Nov 2026. Every direct dependency stays on its major
version (for 0.x packages, on its minor); no package was added or removed; TypeScript versions are unchanged. Every
project installs from its lockfile and passes typecheck, tests and build with the same test counts as before.

Advisories reported by `npm audit`, `pnpm audit` and `bun audit`, before → after: critical 2 → 0, high 185 → 46,
moderate 258 → 83, low 27 → 7. Fifteen of the 21 now report no critical or high advisory.

Main moves: `zod` 4.6.7, `next` 16.4.6, `react` 19.3.1, `ai` 7.0.177, `@ai-sdk/openai` 4.0.121,
`@modelcontextprotocol/sdk` 1.32.2, `@langchain/core` 1.4.2, `@langchain/langgraph` 1.7.5, `fastify` 5.12.8,
`js-yaml` 5.5.0, `sharp` 0.35.5, `vite` 8.3.8 (board), `vitest` 4.1.12, `bullmq` 5.81.5, `express` 5.3.0,
`@copilotkit/*` 1.89.0, `@google/genai` 2.32.0, `jest` 30.5.2.

### Known residual items (1 Dec 2026)

High advisories that remain, each because the only fix is a major version jump (or, for a 0.x package, a minor
jump) of a direct dependency, or sits inside a dependency that pins the affected version:

- **ch08 multi-agent-etl (17) and ch09 kaiban-distributed (16):** the `kaibanjs` 0.x chain (`@langchain/*` 0.3.x,
  `@kaibanjs/tools`, `@kaibanjs/workflow`, `openai`, `zod` 3.x) and `langsmith` below 0.6.0. In ch09 also
  `@opentelemetry/sdk-node` and `@opentelemetry/auto-instrumentations-node`, whose fixes are 0.x minor jumps.
- **ch09 board (1):** `happy-dom` 20.x, a test-only dependency; the fix is 21.0.4.
- **ch01 customer-support (8):** `undici` 5.x, `@fastify/busboy` and `graphql-scalars`, pinned inside
  `@copilotkit/runtime` 1.89.0 (the newest 1.x); `vite` 8.1.5 through `vitest`.
- **ch02-environment (1):** `vite` 8.1.5 through `vitest` (pnpm keeps that version although 8.3.8 is in range).
- **ch14 observable-agent (3):** OpenTelemetry 0.203.0 packages pinned inside `@traceloop/node-server-sdk` 0.27.0.

The weekly Dependabot pull request keeps the rest current. `@types/bun` is at 1.4.4 while CI runs Bun 1.3.14;
typecheck and tests pass.

### Added

- `.github/dependabot.yml`: a weekly grouped Dependabot pull request against `updates` for the npm
  (including pnpm), Bun and GitHub Actions ecosystems; same-major updates only for the dependencies,
  releases at least 7 days old.
- `.github/workflows/weekly.yml`: every Monday it starts `ci.yml` on `updates`; a failed run opens an
  issue assigned to the maintainer, and a green run closes it.

### Changed

- `ci.yml`: adds `workflow_dispatch` and the `report` job (the issue described above); the third-party
  actions are pinned by commit SHA (`actions/checkout` v7.0.1, `actions/setup-node` v7.1.0,
  `pnpm/action-setup` v6.1.1, `oven-sh/setup-bun` v2.2.0).
- `CITATION.cff`: drops the stale `version`; adds the book URL and ISBN.

### Docs

- README, CONTRIBUTING and SECURITY: a "Branches and tags" passage, the weekly automation, and the
  statement that `main` receives no code changes (the one commit after the print tag adds notices
  and automation files); the security-advisories row no longer says "transitive-only".
- The book byline reads "Andrei N. Besleaga" and the protocol name is written Agent2Agent in prose.
- ch17 AgenticMedicalImagingHelper design documents (PRD, PLAN, SPEC, SECURITY_CHECKLIST, threat
  model, ADRs, e2e scenarios): approver, reviewer and author entries read "AI assistant
  (human-reviewed)".

## [updates] — 2026-10-29

### Docs

- Docs: audit fixes (28 findings): companion docs match the code (names, counts, test commands,
  stage order, llms.txt).
- CONTRIBUTING and SECURITY carry the branch policy already on `main` (`main` is frozen and
  read-only; every fix goes to `updates`); `main` is named by its tag `v1.0.0-print`; ch13 and
  ch14 PRODUCT.md use the book's subtitle; reader-facing docs say "the book" instead of "the
  manuscript"; ch17 keeps two unreachable sources as plain text.
- ch01 customer-support and enterprise-risk-auditor READMEs, the ch17 README and the
  AgenticMedicalImagingHelper PRD say Node.js 22+, matching `engines`.

### Fixed

- **ch15 compliance-proxy:** `AGENT_TLS_TERMINATED` and `AUDIT_LOG_ENCRYPTED_AT_REST` accept only
  `true` or `false`; `false` is now read as false (previously any non-empty value read as true).
- **ch02:** `scripts/check-prereqs.sh` requires Node 22, matching `engines` and the README.
- **ch01:** the customer-support and enterprise-risk-auditor Dockerfiles start from `node:22-alpine`,
  matching `engines` (`>=22`); they used `node:20-alpine`.
- **ch01 customer-support:** the Docker image builds again: the `deps` stage installs `python3`, `make`
  and `g++`, which `better-sqlite3` 13 needs (it publishes no prebuilt binaries). The README describes
  the two-stage build as it is.
- **Docs and tests (final audit proposals):** ch17 AgenticMedicalImagingHelper PLAN.md is marked a
  historical design record and `BOOTSTRAP_MISSION.md` is removed (agent prompt, not product
  documentation); ch13 personal-agent pins the `@hono/node-server` override to `2.0.11`; the ch09
  kaiban-distributed README drops an unsupported superlative and the integration guide's Files 2-4
  use the shared module; the ch06 experience-buffer test (a) fills 256 entries instead of 1024 and
  runs in about half a second.
- **Docs:** cross-repository pass: the printed protocol name Agent2Agent (A2A), Next.js 16 where the
  docs name the version, four vendored kaiban-distributed anchors, the parity sentence in
  KNOWN-DIFFERENCES, and pointers to this changelog instead of a private corrections log.

## [updates] — 2026-10-21

### Merged

- `main` merged into `updates` (19 commits: README/KNOWN-DIFFERENCES, PRODUCT.md title fixes,
  ch07 hermeticity fix, chapter READMEs). Where both branches changed a file, the `updates`
  version was kept: it already carried each `main` fix.

### Security

- **ch01 risk-auditor + customer-support:** `next` 16.2.11 → 16.4.2 (two critical RCE advisories).
- **ch15 compliance-proxy:** `fast-jwt` 6.2.4 → 6.3.5 via `overrides`.
- **ch01 customer-support, ch09, ch12, ch13, ch16:** `proxy-addr` 2.0.7 → 2.0.8 via overrides/lockfiles.

### Fixed

- **ch07:** the offline proposer fallback now keeps one scripted proposer per run, so the loop
  converges in 3 iterations without a key or with a retired model (previously it never converged).
- **ch11:** `npm test` is hermetic: provider keys in the shell are ignored unless `RUN_LIVE_TESTS=1`.

## [updates] — 2026-07-22

### Security (also cherry-picked to `main`)

- **ch01 customer-support — Next.js RCE.** `main` patches the vulnerable `next` override
  (15.3.2 → 15.5.14, GHSA-9qr9-h5gf-34mp); `updates` moves to Next 16.x, which is not affected.
- **ch16 hybrid-agent — sandbox host-shell escape.** `KubernetesSandbox` no longer builds a
  `/bin/sh -c "<command>"` string for `child_process.exec` (where `$(…)`/backticks expanded on the
  **host**); it now uses `execFile("kubectl", [...])` with an argv array — no host shell. Added a
  regression test asserting a `$(…)` payload reaches `execFile` as one literal argument.

### Fixed (correctness — also cherry-picked to `main`)

- **ch01 enterprise-risk-auditor — message duplication.** LangGraph nodes returned the whole message
  history under an append-reducer, growing it quadratically. Nodes now return only the delta.
- **ch01 enterprise-risk-auditor — human-in-the-loop resume.** Approval re-invoked the whole graph
  (re-scraping and re-scoring). Now uses a `MemorySaver` checkpointer + `interrupt` + `thread_id`
  resume, so only the finalize/reject path runs on approval.
- **ch01 customer-support — request timeout.** The chat route's `AbortController` signal is now passed
  to `graph.invoke`, so a timeout actually cancels the run instead of leaving detached work.

### Changed — dependency modernization (latest-stable, `updates`-only)

- **TypeScript 7.0.2** on 14 projects (the native `tsgo` compiler); the other 5 stay on 5.9.3 because
  their toolchains don't yet support TS 7 cleanly (see the README's *What differs from `main`* table).
- **Node 24 LTS** baseline; `engines` raised to `>= 22` across all projects.
- **AI / LLM SDKs:** Vercel AI SDK v7 (`ai@7`, `@ai-sdk/*@4`); `@langchain/langgraph` 1.x +
  `@langchain/core` 1.x; `openai` and `@anthropic-ai/sdk` latest; `@modelcontextprotocol/sdk` latest;
  `grammy` latest.
- **ch17 medical-imaging:** migrated off the vendor-abandoned `@google/generative-ai` (support ended
  2025-08-31) to the official **`@google/genai`** SDK, behind an unchanged `GeminiClient` port.
- **Validation:** `zod` 3 → 4 (forces the two-argument `z.record(key, value)` form — the one recurring
  book-listing delta, recorded here).
- **ch15 compliance-proxy:** Fastify + plugins latest, `js-yaml` 5 (clears a quadratic-DoS advisory);
  regenerated the expired dev TLS test fixture (now valid to 2036).
- **ch09 kaiban-distributed:** dependency refresh and the `ws`-chain high advisories cleared; **kaibanjs
  stays at the book version 0.23.1** (the standalone kaiban 2.0 is a separate project — this repo
  tracks the book). tailwind held at 3.x on the board (Tailwind 4's CSS-first model breaks the build).

### Added (also present on `main`)

- **ch03 `patterns-sampler`** — 8 minimal, offline-deterministic agentic-pattern demos with in-code
  logical-schema comments (Five-Step Loop, Reflection, Tool Use, Planning-DAG, Supervisor,
  Evaluator-Optimizer, Routing, Handoff).
- **ch10 `archetype-arena`** — the four team topologies (hierarchical / consensus / round-robin /
  blackboard) compared on one ticket batch with a metrics table.
- Per-project `docs/PRODUCT.md` + architecture/screenshot diagrams; a repo-root `llms.txt`.

### Quality / cleanup (`updates`-only)

- **ch09 kaiban-distributed:** moved the messaging port to `src/application/ports/` (clean-architecture
  direction), de-duplicated the example driver-factory/build-security-deps copies, removed duplicate
  vitest configs, collapsed the error-walker helpers, injected a clock into the two JWT auth tests.
- **ch01 customer-support:** single-source `LlmGateway` contract; wired `closeMcpClient` into a
  shutdown hook; worker-node factory. The illustrative-but-unwired reference modules (Azure deployment
  adapters, the clean-architecture controllers/presenters, the supervisor transfer-tools) are retained
  with an "illustrative reference — not wired into the default runtime" header.
- **ch08 multi-agent-etl:** the invoice PDF now defaults to the bundled local sample (the KaibanJS
  `PdfSearch` tool reads a local file under Node), so the demo's extraction leg runs out of the box.

### Known residual items (not blocking)

The current list is in the entry of 2026-12-01 above ("Known residual items (1 Dec 2026)"). The items below are the state of July 2026.

- **typescript-eslint** has no TS 7 release yet (peer-caps `typescript < 6.1.0`); the affected TS 7
  projects run typecheck/test/build green, and `lint` is excluded from the keyless verify set.
- **ch14 observable-agent:** a few advisories live inside `@traceloop/node-server-sdk`'s pinned internal
  OpenTelemetry — must be fixed upstream; the repo's own top-level OTel packages are current.
- **ch09 kaiban / ch08 etl:** residual moderate advisories are locked inside kaibanjs's pinned
  `@langchain/*` 0.3.x tree (can't move to langchain 1.x without breaking book-compat kaibanjs).
- **ch08 multi-agent-etl:** the historical-pricing (XLS) leg fetches a raw-repo URL via Firecrawl; it
  runs live once the sample repository is public (or point `PRICING_XLS_URL` at a hosted file).

---

For the print-exact companion code, check out the [`main`](https://github.com/andreibesleaga/agentic-ai-architectures/tree/main) branch (tag `v1.0.0-print`).
