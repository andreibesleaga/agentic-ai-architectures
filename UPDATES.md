# Updates

This is the `updates` branch of the *Agentic AI Architectures* companion code — post-book framework
adaptations and dependency modernization, kept in sync with the book's examples and patterns.

The full, dated change list lives in **[`CHANGELOG.md`](./CHANGELOG.md)**. See the
[README](./README.md#what-differs-from-main) for a summary of how this branch differs from the
print-locked [`main`](https://github.com/andreibesleaga/agentic-ai-architectures/tree/main) branch (tag `v1.0.0-print`).

## Fixes after the 2026-07-22 changelog entry

- **2026-10-21 — ch07 validation-reasoning-loop: offline fallback now converges.** The LLM proposer
  re-created the scripted fallback on every call, so a run with a key but a failing provider
  (retired model ID, 4xx, bad JSON, network error) always got plan 1 and exhausted all 5 iterations.
  `makeLlmProposer()` (replaces `llmPropose`) now holds one scripted proposer per run, so the loop
  converges in 3 iterations as the README says. New `src/propose.test.ts` (4 tests, `fetch` stubbed).
  The vendored Ch 6 `src/buffer.ts` is unchanged.
- **2026-10-21 — ch11 concierge-vendor: hermetic `npm test`.** A provider key in the shell made
  `src/test.ts` call OpenRouter and fail on a retired model. New `src/test-setup.ts`, imported first
  by `src/test.ts`, removes `OPENROUTER_API_KEY` unless `RUN_LIVE_TESTS=1` (the same opt-in as ch12).
  New `tests/hermetic.test.ts` sets a fake key + bogus model and proves the full Concierge → Vendor
  path uses the deterministic template with no network call. No new dependencies.
