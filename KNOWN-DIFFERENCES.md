# Notes on this code vs. the printed listings

`main` is the **print baseline** for *Agentic AI Architectures: Multi-Agent System Patterns with
TypeScript* (Wiley, First Edition): every dependency is pinned to the exact version the book was verified
against, so the listings stay reproducible. Post-publication dependency modernisation lives on the
[`updates`](https://github.com/andreibesleaga/agentic-ai-architectures/tree/updates) branch, which
is deliberately never merged into `main`.

Book listings are excerpts — they show the idea, not always the whole runnable file. This note
records the few places where that gap is worth knowing about, so nothing here looks like a bug.

## Listings that are excerpts of something larger

- **Chapter 11, Listing 11.1** shows the task status as a bare string (`status: "working"`). The
  running example streams the full A2A v1.0 envelope, `status: { state: "working" }`, which is the
  wire-correct form; the example's own README records this.
- **Dependency versions** printed inside listings are illustrative. Every `package.json` here pins
  exact versions (no `^`/`~`) and each project commits exactly one lockfile, so a clone reproduces
  the tested baseline rather than resolving a range.
- **Kubernetes and infrastructure manifests** in the text are trimmed for print. The runnable
  manifests under each example's `infra/` are the authoritative ones.

## Scope notes on individual examples

- **Chapter 6 & 7** — Chapter 7's `src/buffer.ts` is a byte-identical vendored copy of Chapter 6's
  (verified with `cmp`; on `updates` both hash `25d249c1c49290daca1483a27dfbe589`, on `main`
  `29470594e779f0d2c1d395d5ce5eaceb`). Vendoring rather than a
  workspace dependency is what keeps each example independently runnable. Edit one, copy to the
  other. Both implement the §6.7 listing verbatim, including its empty-buffer guard.
- **Chapter 7** — the scripted offline proposer's first plan is rejected as `schema-invalid` (the
  step schema requires at least one evidence entry), not as `missing-evidence`. The validator's
  `missing-evidence` branch is exercised directly by `loop.test.ts`, since a schema-valid plan can
  never carry an empty evidence array. The loop's re-proposal behaviour is the same either way.
- **Distributed actor model example** — `examples/ch09-distributed-actor-model/kaiban-distributed/`
  is a vendored snapshot: version 1.4.0, licence GPL-3.0 (as its `package.json` and `LICENSE`
  state), the version the book was written against. The standalone project,
  <https://github.com/andreibesleaga/kaiban-distributed>, has moved on (the current npm release,
  checked 2026-10-30, is 2.0.2). Its repository is GPL-3.0-only and its published npm library is
  Apache-2.0. Use the standalone project for new work.
- **Chapter 14** — `observable-agent` implements its PRD except criterion (e) (pinned semantic
  conventions plus the `gen_ai_latest_experimental` opt-in and its regression test).
- **Chapter 16** — `hybrid-agent`'s `LocalSandbox` is **intentionally unhardened**: it runs commands
  with no isolation so the book can discuss why that is dangerous. See [SECURITY.md](./SECURITY.md).
  Do not copy it into anything real.

- **OpenRouter model ids** — the book prints versioned ids such as `google/gemini-2.5-flash`.
  On `updates` the defaults are OpenRouter's rolling aliases (`~google/gemini-flash-latest` and
  the like), because versioned models are retired; `google/gemini-2.5-flash` and
  `google/gemini-2.5-pro` were, in December 2026. On `main`, set the `OPENROUTER_MODEL*` variables.
- **Chapter 3** — on `updates` the sampler's model call asks for up to 4096 reply tokens (the book
  prints 1024), because a reasoning model can spend the smaller budget on thinking alone.
- **Chapter 8** — on `updates` the extraction task names the invoice path and the script waits for
  the workflow's final state after the automatic approval; see `UPDATES.md` (2026-12-06). The
  book imports `Firecrawl` from `@kaibanjs/tools`; on `updates` `src/index.ts` imports it from
  `src/firecrawl-v2.ts`, the same tool on Firecrawl's v2 address, because the v1 API ended on
  10 December 2026; see `UPDATES.md` (2026-12-08).

## Ports in other languages

Two experimental replicas re-implement the same examples outside the TS/JS ecosystem:
[`agentic-ai-python`](https://github.com/andreibesleaga/agentic-ai-python) and
[`agentic-ai-php`](https://github.com/andreibesleaga/agentic-ai-php). They are **not** print
referenced — this repository is. Each replica documents its own divergences, because a faithful port
sometimes cannot be a literal one: there is no like-for-like KaibanJS equivalent in either
ecosystem and no LangGraph.js equivalent in PHP (Python uses `langgraph`), the Next.js frontends
are not ported, and the replicas additionally require every example to run fully offline with no
API keys.
