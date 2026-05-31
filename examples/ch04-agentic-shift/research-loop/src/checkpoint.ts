import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
// Namespace-style: types live under Anthropic.Messages.* in SDK 0.51+.
type MessageParam = Anthropic.Messages.MessageParam;

export interface Checkpoint {
  threadId: string;
  messages: MessageParam[];
  iter: number;
}

// Checkpoints land next to the running process by default.
// Override with CHECKPOINT_DIR env var (read lazily so tests can set it before import).
function checkpointDir(): string {
  return process.env.CHECKPOINT_DIR ?? join(process.cwd(), "checkpoints");
}

function ensureDir() {
  mkdirSync(checkpointDir(), { recursive: true });
}

function ckPath(threadId: string): string {
  return join(checkpointDir(), `${threadId}.json`);
}

export function loadCheckpoint(threadId: string): Checkpoint {
  ensureDir();
  const path = ckPath(threadId);
  if (existsSync(path)) {
    return JSON.parse(readFileSync(path, "utf8")) as Checkpoint;
  }
  return { threadId, messages: [], iter: 0 };
}

export function saveCheckpoint(c: Checkpoint): void {
  ensureDir();
  writeFileSync(ckPath(c.threadId), JSON.stringify(c, null, 2));
}
