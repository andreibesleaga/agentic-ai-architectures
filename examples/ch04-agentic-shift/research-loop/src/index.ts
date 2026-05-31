import { randomUUID } from "node:crypto";
import { runLoop } from "./loop.js";

const question =
  process.argv[2] ??
  "What is the current status of the EU AI Act's GPAI enforcement timeline?";

// A stable thread ID lets you resume the same session across restarts.
// Pass a fixed ID via env to replay from checkpoint: THREAD_ID=abc npm run dev "..."
const threadId = process.env.THREAD_ID ?? randomUUID();

console.log(`\nresearch-loop  thread=${threadId}\n`);

const answer = await runLoop(threadId, question);

console.log("\n── Final Answer ─────────────────────────────────────────────\n");
console.log(answer);
console.log("\n─────────────────────────────────────────────────────────────\n");
