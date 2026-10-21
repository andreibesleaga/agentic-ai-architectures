// Test-environment guard, imported first by `src/test.ts` (and applied by
// tests/hermetic.test.ts).
//
// `summarizeInventory()` calls OpenRouter whenever OPENROUTER_API_KEY is set.
// A key left in the developer's shell (possibly with a retired or bogus
// OPENROUTER_MODEL) would otherwise make the default `npm test` call the
// network and flip src/test.ts's live/offline assertion. Strip the key unless
// the developer explicitly opts into live testing with RUN_LIVE_TESTS=1, so
// the default run always takes the deterministic template path.
export function applyTestEnv(env: NodeJS.ProcessEnv = process.env): void {
  if (env.RUN_LIVE_TESTS !== "1") {
    delete env.OPENROUTER_API_KEY;
  }
}

applyTestEnv();
