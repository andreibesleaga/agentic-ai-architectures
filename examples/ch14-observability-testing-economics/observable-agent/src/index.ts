#!/usr/bin/env bun
// OTel + OpenLLMetry must initialise before any other import touches the SDKs.
import "./instrument.ts";

import { runAgent } from "./agent.ts";

const DEFAULT_GOAL =
  "What is 2 + 2? Reply with one short sentence ending in FINAL: <answer>.";

async function main(): Promise<number> {
  const goal = process.argv.slice(2).join(" ").trim() || DEFAULT_GOAL;

  const start = Date.now();
  const result = await runAgent(goal);
  const elapsedMs = Date.now() - start;

  process.stdout.write(
    `\n--- result ---\n${JSON.stringify(result, null, 2)}\n`,
  );
  process.stdout.write(`elapsed: ${elapsedMs} ms\n`);

  return result.ok ? 0 : 1;
}

main()
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    process.stderr.write(
      `Unexpected error: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    process.exit(99);
  });
