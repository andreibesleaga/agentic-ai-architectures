# Updates

This is the `updates` branch of the *Agentic AI Architectures* companion code — post-book framework
adaptations and dependency modernization, kept in sync with the book's examples and patterns.

The full, dated change list lives in **[`CHANGELOG.md`](./CHANGELOG.md)**. See the
[README](./README.md#what-differs-from-main) for a summary of how this branch differs from the
print-locked [`main`](https://github.com/andreibesleaga/agentic-ai-architectures/tree/main) branch (tag `v1.0.0-print`).

## Fixes after the 2026-07-22 changelog entry

- **2026-12-06 — OpenRouter defaults are rolling aliases.** OpenRouter stopped serving
  `google/gemini-2.5-flash` and `google/gemini-2.5-pro` in December 2026, so live mode failed with
  a 404 in ch03, ch10, ch14 and ch16 for a reader who set only a key. Every OpenRouter default is
  now an alias that always points to the newest model of its family: `~google/gemini-flash-latest`,
  `~google/gemini-pro-latest`, `~anthropic/claude-haiku-latest` (small tier, and ch07, ch11, ch12)
  and `~openai/gpt-mini-latest` (ch14 verifier). Set the variable to pin a model. `main` keeps the
  printed ids: there, set `OPENROUTER_MODEL` (and the `_SMALL`, `_FRONTIER`, `_PRIMARY` variants)
  to a model OpenRouter serves.
- **2026-12-06 — ch03 patterns-sampler: reply budget 1024 → 4096 tokens.** A reasoning model can
  spend a small budget on thinking alone and return an empty reply, which the planner demo then
  rejects. `src/llm.ts` asks for up to 4096 tokens; the live suite passed three times in a row.
- **2026-12-06 — ch05 memory-data: the live demo completes again.** The OpenAI provider's strict
  mode rejects a schema with a defaulted field (`ResearchBriefSchema.relatedTopics`); `src/llm.ts`
  now passes `strictJsonSchema: false`. Zod still validates the reply; the schema is unchanged.
- **2026-12-06 — ch08 multi-agent-etl: the live demo completes again.** Three faults: the tools
  package was imported through its browser build (now selected explicitly with `createRequire`);
  the extraction task did not name the invoice path, and the PDF tool takes the path on every
  call, so the agent stopped and asked for it (the task text now names it); and `start()` resolves
  at the human-validation pause, so the script reported "no payload" although the workflow
  finished after the automatic approval (it now waits for the final state).
- **2026-12-06 — live tier re-run.** With real provider keys: ch03, ch04, ch10, ch14, ch16, ch17
  live suites pass; the ch01 (eco-pharma, risk-auditor), ch05, ch08, ch11 and ch12 demos complete.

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
