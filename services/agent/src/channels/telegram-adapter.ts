import type { ChannelAdapter } from "./channel-adapter.js";
import type { IncomingMessage, OutgoingMessage } from "../types/channel.types.js";
import { config } from "../config.js";

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    from?: {
      id: number;
      is_bot: boolean;
      first_name: string;
      username?: string;
    };
    chat: {
      id: number;
      type: string;
    };
    text?: string;
    date: number;
  };
}

/**
 * TelegramAdapter — implements ChannelAdapter for Telegram Bot API.
 * userId here is the internal Conek user UUID (resolved before calling this).
 */
export class TelegramAdapter implements ChannelAdapter {
  readonly channel = "telegram";

  parseIncoming(raw: unknown): IncomingMessage {
    const update = raw as TelegramUpdate;
    const msg = update.message;

    if (!msg) throw new Error("Telegram update has no message");
    if (!msg.text) throw new Error("Telegram message has no text content");
    if (!msg.from) throw new Error("Telegram message has no sender");

    return {
      channel: "telegram",
      channelChatId: String(msg.chat.id),
      userId: "", // filled in by the route after user resolution
      text: msg.text,
      raw: update,
    };
  }

  formatOutgoing(text: string, conversationId?: string): OutgoingMessage {
    return {
      text,
      parseMode: "Markdown",
      conversationId,
    };
  }

  async sendMessage(chatId: string, message: OutgoingMessage): Promise<void> {
    const token = config.telegram.botToken;
    if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured");

    const url = `https://api.telegram.org/bot${token}/sendMessage`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: message.text,
        parse_mode: message.parseMode ?? "Markdown",
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Telegram sendMessage failed: ${response.status} ${err}`);
    }
  }

  /**
   * Send a typing indicator to the chat.
   */
  async sendTyping(chatId: string): Promise<void> {
    const token = config.telegram.botToken;
    if (!token) return;

    await fetch(`https://api.telegram.org/bot${token}/sendChatAction`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, action: "typing" }),
    }).catch(() => {
      // Non-fatal
    });
  }
}

export const telegramAdapter = new TelegramAdapter();
