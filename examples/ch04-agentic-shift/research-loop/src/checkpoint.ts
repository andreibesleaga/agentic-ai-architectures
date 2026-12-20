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

// The thread id becomes part of a file name, so only a plain id is allowed (no "..", no "/").
const THREAD_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

function ckPath(threadId: string): string {
  if (!THREAD_ID_PATTERN.test(threadId)) {
    throw new Error("Invalid thread id: use 1 to 64 letters, digits, underscores or hyphens");
  }
  return join(checkpointDir(), `${threadId}.json`);
}

export function loadCheckpoint(threadId: string): Checkpoint {
  const path = ckPath(threadId); // checked before the disk is touched
  ensureDir();
  if (existsSync(path)) {
    return JSON.parse(readFileSync(path, "utf8")) as Checkpoint;
  }
  return { threadId, messages: [], iter: 0 };
}

export function saveCheckpoint(c: Checkpoint): void {
  const path = ckPath(c.threadId); // checked before the disk is touched
  ensureDir();
  writeFileSync(path, JSON.stringify(c, null, 2));
}
