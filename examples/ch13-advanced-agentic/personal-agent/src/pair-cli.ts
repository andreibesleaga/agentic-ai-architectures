// Operator-side pairing CLI. Equivalent of the manuscript's
// `openclaw pairing approve <channel> <code>` — but local-only.
//
// Usage:
//   bun run pair list                          # show current pairings
//   bun run pair approve telegram 123456789    # approve a Telegram user id
//   bun run pair approve-code AB12CD           # consume a pending code
//   bun run pair revoke telegram 123456789     # remove an approval
//
// Writes to ./pairing.json (PAIRING_FILE overrides the path).

import { createPairingManager } from "./pairing.ts";
import type { Channel } from "./types.ts";

function isChannel(value: string): value is Channel {
  return value === "telegram" || value === "cli";
}

async function main(): Promise<void> {
  const path = process.env.PAIRING_FILE ?? "./pairing.json";
  const mgr = createPairingManager(path);
  const [cmd, ...args] = process.argv.slice(2);

  switch (cmd) {
    case "list": {
      const file = await mgr.list();
      const approved = Object.keys(file.approved);
      const pending = Object.entries(file.pending);
      console.log(`Approved (${approved.length}):`);
      for (const k of approved) console.log(`  ${k}`);
      console.log(`Pending (${pending.length}):`);
      for (const [code, v] of pending) {
        console.log(`  ${code}  →  ${v.channel}:${v.fromId}`);
      }
      return;
    }
    case "approve": {
      const [channel, fromId] = args;
      if (!channel || !fromId || !isChannel(channel)) {
        console.error("usage: bun run pair approve <telegram|cli> <fromId>");
        process.exit(2);
      }
      await mgr.approve(channel, fromId);
      console.log(`Approved ${channel}:${fromId}`);
      return;
    }
    case "approve-code": {
      const [code] = args;
      if (!code) {
        console.error("usage: bun run pair approve-code <CODE>");
        process.exit(2);
      }
      const result = await mgr.approveByCode(code);
      if (!result) {
        console.error(`Unknown pairing code: ${code}`);
        process.exit(1);
      }
      console.log(`Approved ${result.channel}:${result.fromId} via code ${code}`);
      return;
    }
    case "revoke": {
      const [channel, fromId] = args;
      if (!channel || !fromId || !isChannel(channel)) {
        console.error("usage: bun run pair revoke <telegram|cli> <fromId>");
        process.exit(2);
      }
      const file = await mgr.list();
      delete file.approved[`${channel}:${fromId}`];
      const { promises: fs } = await import("node:fs");
      await fs.writeFile(path, JSON.stringify(file, null, 2) + "\n", "utf8");
      console.log(`Revoked ${channel}:${fromId}`);
      return;
    }
    default:
      console.error(
        "Commands: list | approve <channel> <fromId> | approve-code <CODE> | revoke <channel> <fromId>",
      );
      process.exit(2);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
