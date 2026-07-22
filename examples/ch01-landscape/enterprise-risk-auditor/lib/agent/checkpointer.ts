// lib/agent/checkpointer.ts
//
// A single in-process MemorySaver shared by /api/agent and /api/approve so that
// the state audited during the first request survives until the CISO approves
// or rejects in a later request. This is the HITL persistence layer: the audit
// pauses at the approval gate and resumes from the saved checkpoint — the
// research, compliance and analysis nodes are never re-run.
//
// MemorySaver keeps checkpoints in RAM; a production deployment would swap this
// for a durable saver (e.g. Postgres/SQLite) so approvals survive restarts and
// work across multiple server instances.
import { MemorySaver } from '@langchain/langgraph';

let checkpointer: MemorySaver | undefined;

export function getCheckpointer(): MemorySaver {
  if (!checkpointer) {
    checkpointer = new MemorySaver();
  }
  return checkpointer;
}
