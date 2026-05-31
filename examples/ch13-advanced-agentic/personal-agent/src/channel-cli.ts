// CLI channel adapter. Reads one prompt per line on stdin, wraps it in a
// `ChannelMessage`, hands it to the orchestrator, and writes the reply to
// stdout. This is the "structurally identical second channel" the manuscript
// names — proves the channel abstraction without an external token, and lets
// `bun test` cover the full orchestrator end-to-end.

import { createInterface } from "node:readline";
import type { ChannelMessage } from "./types.ts";

export type ChannelHandler = (msg: ChannelMessage) => Promise<void>;

export function startCliChannel(
  onMessage: ChannelHandler,
  onClose?: () => void,
): { close: () => void } {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: "> ",
    terminal: process.stdout.isTTY,
  });

  rl.prompt();

  // Process prompts strictly in order. `readline` emits every queued `line`
  // event (and then `close`) synchronously for piped, non-TTY input, so the
  // handler must chain off this promise rather than run concurrently.
  let pending: Promise<void> = Promise.resolve();

  rl.on("line", (raw) => {
    const text = raw.trim();
    if (text.length === 0) {
      rl.prompt();
      return;
    }
    const msg: ChannelMessage = {
      fromId: "local-cli",
      channel: "cli",
      sessionId: "cli-1",
      text,
      reply: async (replyText) => {
        process.stdout.write(replyText + "\n");
      },
    };
    pending = pending.then(async () => {
      try {
        await onMessage(msg);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        process.stdout.write(`Sorry — ${detail}\n`);
      }
      rl.prompt();
    });
  });

  rl.on("close", () => {
    // Drain any in-flight prompt before signalling close, otherwise piped
    // input would shut the agent down mid-response.
    void pending.then(() => {
      process.stdout.write("\n");
      onClose?.();
    });
  });

  return {
    close: () => rl.close(),
  };
}
