# Changelog — `updates` branch

All notable changes on the `updates` branch relative to the print-locked `main` branch (tag `v1.0.0-print`).
This branch keeps the book's examples and patterns intact; it forward-ports dependencies, adopts
TypeScript 7 where the toolchain supports it, and applies the July 2026 audit fixes. The book text is
unaffected except for the minimal deltas recorded in this changelog.

The format is loosely based on [Keep a Changelog](https://keepachangelog.com/). Dates are ISO-8601.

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

### Known residual items (transitive-only; not blocking)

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
