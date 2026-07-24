// Telegram channel adapter (grammY, long-polling).
//
// - Inbound text → `ChannelMessage` with `text`.
// - Inbound photo → `ChannelMessage` with `text` (caption or "[image]") plus
//   `imageBase64` + `imageMime`. We grab the largest PhotoSize, resolve its
//   file_path via `ctx.api.getFile`, fetch the bytes from the Telegram CDN,
//   and base64-encode them so the orchestrator can pass an Anthropic
//   `image` content block to a vision-capable model (§13.10.1 acceptance (c)).
// - Outbound: `msg.reply(text)` wraps `ctx.reply(text)`.

import { Bot } from "grammy";
import type { ChannelMessage } from "./types.ts";

export type ChannelHandler = (msg: ChannelMessage) => Promise<void>;

interface FetchedImage {
  base64: string;
  mime: "image/png" | "image/jpeg" | "image/gif" | "image/webp";
}

function mimeFromPath(path: string): FetchedImage["mime"] {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export interface TelegramChannel {
  start: () => Promise<void>;
  stop: () => Promise<void>;
}

export function createTelegramChannel(
  token: string,
  onMessage: ChannelHandler,
): TelegramChannel {
  const bot = new Bot(token);

  async function fetchImage(fileId: string): Promise<FetchedImage | null> {
    try {
      const file = await bot.api.getFile(fileId);
      if (!file.file_path) return null;
      const url = `https://api.telegram.org/file/bot${token}/${file.file_path}`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = new Uint8Array(await res.arrayBuffer());
      const base64 = Buffer.from(buf).toString("base64");
      return { base64, mime: mimeFromPath(file.file_path) };
    } catch {
      return null;
    }
  }

  bot.on("message:text", async (ctx) => {
    const fromId = String(ctx.from?.id ?? "unknown");
    const msg: ChannelMessage = {
      fromId,
      channel: "telegram",
      sessionId: String(ctx.chat.id),
      text: ctx.message.text,
      reply: async (text) => {
        await ctx.reply(text);
      },
    };
    await onMessage(msg);
  });

  bot.on("message:photo", async (ctx) => {
    const photos = ctx.message.photo;
    const largest = photos[photos.length - 1]; // grammY returns smallest→largest
    if (!largest) return;
    const image = await fetchImage(largest.file_id);

    const fromId = String(ctx.from?.id ?? "unknown");
    const msg: ChannelMessage = {
      fromId,
      channel: "telegram",
      sessionId: String(ctx.chat.id),
      text: ctx.message.caption ?? "Describe this image.",
      ...(image
        ? { imageBase64: image.base64, imageMime: image.mime }
        : {}),
      reply: async (text) => {
        await ctx.reply(text);
      },
    };
    await onMessage(msg);
  });

  bot.catch((err) => {
    console.error("[telegram] handler error:", err);
  });

  return {
    start: () => bot.start(),
    stop: () => bot.stop(),
  };
}
