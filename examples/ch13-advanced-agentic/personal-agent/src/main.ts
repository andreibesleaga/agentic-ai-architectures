// Entry point. Boots the MCP filesystem client, wires the orchestrator,
// starts both channel adapters, installs SIGINT/SIGTERM for clean shutdown.

import { createFsClient } from "./fs-mcp.ts";
import { defaultLlmClient } from "./llm.ts";
import { run as runOrchestrator } from "./orchestrator.ts";
import { createPairingManager, ensureCliApproved } from "./pairing.ts";
import { startCliChannel } from "./channel-cli.ts";
import { createTelegramChannel } from "./channel-telegram.ts";
import { budgetFromEnv } from "./budget.ts";
import { createTelemetry } from "./telemetry.ts";
import type { ChannelMessage } from "./types.ts";

async function main(): Promise<void> {
  const agentHome = process.env.AGENT_HOME ?? "./agent-home";

  // 1. Connect to the local MCP filesystem server (the sandbox boundary).
  const fs = await createFsClient(agentHome);

  // 2. Build deps the orchestrator needs.
  const pairing = createPairingManager(process.env.PAIRING_FILE ?? "./pairing.json");
  await ensureCliApproved(pairing);
  const llm = defaultLlmClient();
  const budgetOptions = budgetFromEnv();

  const handle = async (msg: ChannelMessage): Promise<void> => {
    const telemetry = createTelemetry();
    const result = await runOrchestrator(msg, {
      llm,
      fs,
      pairing,
      telemetry,
      budgetOptions,
    });
    if (result.ok) {
      await msg.reply(result.output);
    } else {
      const detail = result.detail ? ` ${result.detail}` : "";
      await msg.reply(`Sorry — ${result.reason}.${detail}`);
    }
  };

  // Graceful shutdown — matches the ch12 pattern. Runs once; triggered by a
  // signal or by the CLI channel reaching end-of-input (piped/EOF stdin).
  let shuttingDown = false;
  const shutdown = async (): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      cli.close();
      if (telegram) await telegram.stop();
      await fs.close();
    } finally {
      process.exit(0);
    }
  };

  // 3. Start the CLI adapter unconditionally — needs no credentials.
  // When stdin hits EOF (piped input), the channel closes and we shut down
  // cleanly instead of hanging on an otherwise-idle event loop.
  const cli = startCliChannel(handle, () => {
    void shutdown();
  });

  // 4. Start the Telegram adapter only if a token is present.
  const telegramToken = process.env.TELEGRAM_BOT_TOKEN;
  const telegram = telegramToken
    ? createTelegramChannel(telegramToken, handle)
    : null;
  if (telegram) {
    console.error("[telegram] starting long-polling…");
    // bot.start() blocks until stop() — don't await it on the main path.
    void telegram.start().catch((err: unknown) => {
      console.error("[telegram] start failed:", err);
    });
  } else {
    console.error(
      "[telegram] TELEGRAM_BOT_TOKEN not set — Telegram adapter disabled, CLI still active.",
    );
  }

  // 5. Wire signal-driven shutdown (the EOF path is wired into the CLI above).
  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}

main().catch((err: unknown) => {
  console.error("[fatal]", err);
  process.exit(1);
});
