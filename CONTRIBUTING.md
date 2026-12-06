# Contributing

Thanks for reading the book and looking at the code. This repository has one
unusual constraint that shapes everything below: **the `main` branch is printed
in a book.**

## The two branches

| Branch | Purpose | Accepting changes? |
| ------ | ------- | ------------------ |
| `main` | The print baseline. Its listings appear verbatim in *Agentic AI Architectures*. Frozen and read-only; it receives no code changes (the only commit after the print tag adds notices and automation files); tag `v1.0.0-print` marks it (`v0.1` and `v0.2` are earlier pre-print snapshots). | No. Every fix — security, correctness or documentation — goes to `updates`. |
| `updates` | Post-publication modernization — latest-stable dependencies, newer TypeScript. Never merged into `main`. | Yes. **Send pull requests here.** |

If a change would make the code differ from what a reader sees on the page, it
belongs on `updates`. If you have found an outright error in a printed listing,
please open an issue — those are tracked as book errata, not silently patched.

## Reporting an issue

Issues are welcome, especially:

- A printed listing that does not match the repository.
- A `README.md` or `docs/PRODUCT.md` claim that is not true of the code
  (wrong test counts, wrong commands, wrong architecture description).
- An example that fails to run from a clean clone by following its README.

Please say which **branch** and which **project folder**, paste the exact command
and its output, and include your Node/Bun/pnpm versions. For security reports,
follow [SECURITY.md](./SECURITY.md) instead of opening a public issue; report privately at
<https://github.com/andreibesleaga/agentic-ai-architectures/security/advisories/new>.

## Running things locally

Each project is self-contained and independent — there is no root install. Work
inside the project folder and use whichever package manager owns its lockfile:

```bash
npm ci                          # package-lock.json
pnpm install --frozen-lockfile  # pnpm-lock.yaml
bun install --frozen-lockfile   # bun.lock
```

Then run that project's own scripts, typically `typecheck`, `test`, and where it
applies `build`. Check the project's `README.md` — it lists the exact commands.

The verified toolchain baseline is in the root [README](./README.md#verified-build-baseline).

CI runs the same thing. [`ci.yml`](./.github/workflows/ci.yml) installs each
project from its lockfile and runs its default offline suite (`npm test`,
`pnpm test` or `bun run test`) on every push and pull request to
`updates`: one job per project, grouped by toolchain, no secrets. Live suites
(`tests/live/`, `RUN_LIVE_TESTS`) and the Docker / Kubernetes end-to-end
suites are not run in CI; run them locally as each project's README describes.

Dependabot proposes same-major updates once a quarter, as one grouped pull request per ecosystem against `updates` (releases at least 7 days old),
and the maintainer merges it. Every Monday the full offline suite runs on `updates`; a
failure opens an issue. No response times are promised.

## What a good change looks like

- **Every default test suite runs offline and keyless.** An API key must always
  be optional, with a deterministic mock behind the same seam. If a test needs
  the network, gate it behind `RUN_LIVE_TESTS=1` (or the project's documented
  equivalent) and put it under `tests/live/`.
- **No wall-clock or timing-dependent assertions.** Inject a clock instead;
  several projects export a `FakeClock` for exactly this.
- **Dependencies are pinned to exact versions** — no `^` or `~`, anywhere. That
  pinning is what lets a reader in 2027 resolve the same tree the book was
  written against. One lockfile per project, always committed.
- **Docs must stay true.** If you change a test count, a command, a file layout
  or an architecture decision, update that project's `README.md`, its
  `docs/PRODUCT.md` and its `llms.txt` in the same change.
- **Keep it small and readable.** These examples are teaching artefacts; the
  clearest version that demonstrates the pattern beats the most complete one.
- Run `typecheck` and `test` for every project you touched before opening the PR,
  and say in the PR what you ran and what you saw.

## Licence

Contributions are accepted under the repository's licence: MIT, except
`examples/ch09-distributed-actor-model/kaiban-distributed/` and
`examples/ch17-ethics-alignment-sustainability/AgenticMedicalImagingHelper/`,
which are GPL-3.0 and ship their own `LICENSE`.
