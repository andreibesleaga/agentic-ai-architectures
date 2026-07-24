// Bun test preload (wired via bunfig.toml's [test].preload).
//
// `bun test` auto-loads the local `.env` file into the PARENT test process
// before any test file runs — unconditionally, with no CLI flag to opt out.
// If a real OPENROUTER_API_KEY sits in `.env` (as it does for local dev),
// that would silently flip server.test.ts's conditional assertion (b₂) from
// "offline template" to "live LLM call" on every default `bun test` run.
//
// Fix: strip the key from the parent's env unless the developer explicitly
// opts into live testing with RUN_LIVE_TESTS=1. This file runs before any
// test file's top-level code, including its imports, so the deletion is in
// effect by the time server.test.ts reads process.env.OPENROUTER_API_KEY.
if (process.env.RUN_LIVE_TESTS !== "1") {
  delete process.env.OPENROUTER_API_KEY;
}
