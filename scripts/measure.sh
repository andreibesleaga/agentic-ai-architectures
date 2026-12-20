#!/usr/bin/env bash
# Fault-injection measurement for the two examples that have a fault stub.
# Usage: scripts/measure.sh [YYYY-MM-DD]   (default: today)
# Needs `npm ci` in research-loop and `bun install --frozen-lockfile` in
# validation-reasoning-loop first. No network, no API key.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
date_str="${1:-$(date +%F)}"
out="$root/results/$date_str.md"
rl="$root/examples/ch04-agentic-shift/research-loop"
vl="$root/examples/ch07-reasoning-decision-patterns/validation-reasoning-loop"

rows_rl="$(cd "$rl" && npx tsx tests/support/measure.ts)"
rows_vl="$(cd "$vl" && bun tests/support/measure.ts)"

mkdir -p "$root/results"
{
  echo "# Fault-injection measurements"
  echo
  echo "As of $date_str. Seeded runs with the fault stub; no network, no API key. Command: \`scripts/measure.sh $date_str\`."
  echo "Run times are indicative: one laptop, not under fixed measurement conditions."
  echo
  echo "| Example | Fault | Runs | Finished with an answer | Model calls per run (mean) | Run time per run, ms (median) |"
  echo "| --- | --- | --- | --- | --- | --- |"
  echo "$rows_rl"
  echo "$rows_vl"
  echo
  echo "Each row is 50 runs, seeds 1 to 50. A single fault is injected on the first model call. \"mixed 30 %\" uses a seeded schedule with rate 0.3 over all eight faults. \"Finished with an answer\" counts runs that ended with a non-empty answer text after trimming. A cut-off text counts as finished; an empty one does not. For research-loop the answer is the returned text. For validation-reasoning-loop it is an accepted plan with at least one step (\`ok: true\`). Runs that ended with an error, an empty text or an \`ok: false\` result do not count."
} > "$out"
echo "wrote $out"
