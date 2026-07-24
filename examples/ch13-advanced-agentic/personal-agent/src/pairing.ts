// DM-pairing manager. The manuscript §13.7.1 / §13.10.1 (a) describes this gate:
// a new sender on any channel must be approved before the orchestrator spends
// LLM tokens on them. We persist the allowlist (and pending codes) to a JSON
// file so approvals survive restarts.
//
// The manuscript references an external `openclaw pairing approve …` CLI;
// `pair-cli.ts` is the local equivalent.

import { promises as fs } from "node:fs";
import { randomBytes } from "node:crypto";
import type { Channel } from "./types.ts";

interface PairingsFile {
  approved: Record<string, true>; // key = `${channel}:${fromId}`
  pending: Record<string, { channel: Channel; fromId: string }>; // key = code
}

export interface PairingManager {
  isApproved(channel: Channel, fromId: string): Promise<boolean>;
  requestPairing(channel: Channel, fromId: string): Promise<string>; // → code
  approve(channel: Channel, fromId: string): Promise<void>;
  approveByCode(code: string): Promise<{ channel: Channel; fromId: string } | null>;
  list(): Promise<PairingsFile>;
}

const DEFAULT_PATH = "./pairing.json";

function key(channel: Channel, fromId: string): string {
  return `${channel}:${fromId}`;
}

async function load(path: string): Promise<PairingsFile> {
  try {
    const raw = await fs.readFile(path, "utf8");
    const parsed = JSON.parse(raw) as Partial<PairingsFile>;
    return {
      approved: parsed.approved ?? {},
      pending: parsed.pending ?? {},
    };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return { approved: {}, pending: {} };
    }
    throw err;
  }
}

async function save(path: string, file: PairingsFile): Promise<void> {
  await fs.writeFile(path, JSON.stringify(file, null, 2) + "\n", "utf8");
}

export function createPairingManager(path: string = DEFAULT_PATH): PairingManager {
  return {
    async isApproved(channel, fromId) {
      const file = await load(path);
      return file.approved[key(channel, fromId)] === true;
    },

    async requestPairing(channel, fromId) {
      const file = await load(path);
      // Reuse an existing pending code for this sender if one is already issued.
      const existing = Object.entries(file.pending).find(
        ([, v]) => v.channel === channel && v.fromId === fromId,
      );
      if (existing) return existing[0];

      const code = randomBytes(3).toString("hex").toUpperCase(); // 6 hex chars
      file.pending[code] = { channel, fromId };
      await save(path, file);
      return code;
    },

    async approve(channel, fromId) {
      const file = await load(path);
      file.approved[key(channel, fromId)] = true;
      // Sweep any pending entries for this sender.
      for (const [code, v] of Object.entries(file.pending)) {
        if (v.channel === channel && v.fromId === fromId) delete file.pending[code];
      }
      await save(path, file);
    },

    async approveByCode(code) {
      const file = await load(path);
      const pending = file.pending[code.toUpperCase()];
      if (!pending) return null;
      file.approved[key(pending.channel, pending.fromId)] = true;
      delete file.pending[code.toUpperCase()];
      await save(path, file);
      return pending;
    },

    async list() {
      return load(path);
    },
  };
}

// Convenience for `main.ts`: ensure the local CLI sender is always approved.
export async function ensureCliApproved(mgr: PairingManager): Promise<void> {
  if (!(await mgr.isApproved("cli", "local-cli"))) {
    await mgr.approve("cli", "local-cli");
  }
}
