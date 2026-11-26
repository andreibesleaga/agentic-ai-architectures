# Notes on this code vs. the printed listings

`main` is the **print baseline** for *Agentic AI Architectures: Multi-Agent System Patterns with
TypeScript* (Wiley, 2026): every dependency is pinned to the exact version the book was verified
against, so the listings stay reproducible. Post-publication dependency modernisation lives on the
[`updates`](https://github.com/andreibesleaga/agentic-ai-architectures/tree/updates) branch, which
is deliberately never merged into `main`.

Book listings are excerpts — they show the idea, not always the whole runnable file. This note
records the few places where that gap is worth knowing about, so nothing here looks like a bug.

The commit tagged `v1.0.0` differs from `v1.0.0-print` only in root documents, `.github/` files and
the documentation files of the Chapter 17 project (`AgenticMedicalImagingHelper`: neutral wording in
its design documents, and the agent-prompt file `docs/BOOTSTRAP_MISSION.md` removed); no example code
or dependency file changed.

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
  (verified with `cmp`; both hash `29470594e779f0d2c1d395d5ce5eaceb`). Vendoring rather than a
  workspace dependency is what keeps each example independently runnable. Edit one, copy to the
  other. Both implement the §6.7 listing verbatim, including its empty-buffer guard.
- **Chapter 7** — the scripted offline proposer's first plan is rejected as `schema-invalid` (the
  step schema requires at least one evidence entry), not as `missing-evidence`. The validator's
  `missing-evidence` branch is exercised directly by `loop.test.ts`, since a schema-valid plan can
  never carry an empty evidence array. The loop's re-proposal behaviour is the same either way.
- **Chapter 14** — `observable-agent` implements its PRD except criterion (e) (pinned semantic
  conventions plus the `gen_ai_latest_experimental` opt-in and its regression test).
- **Chapter 16** — `hybrid-agent`'s `LocalSandbox` is **intentionally unhardened**: it runs commands
  with no isolation so the book can discuss why that is dangerous. See [SECURITY.md](./SECURITY.md).
  Do not copy it into anything real.

## Ports in other languages

Two experimental replicas re-implement the same examples outside the TS/JS ecosystem:
[`agentic-ai-python`](https://github.com/andreibesleaga/agentic-ai-python) and
[`agentic-ai-php`](https://github.com/andreibesleaga/agentic-ai-php). They are **not** print
referenced — this repository is. Each replica documents its own divergences, because a faithful port
sometimes cannot be a literal one: there is no KaibanJS or LangGraph.js equivalent in those
ecosystems, the Next.js frontends are not ported, and the replicas additionally require every
example to run fully offline with no API keys.
