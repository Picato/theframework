import type { IncomingMessage, OutgoingMessage } from "../types/channel.types.js";

/**
 * Channel adapter interface — normalize input/output across channels.
 * Implement this for each supported channel (web, Telegram, WhatsApp, Slack, etc.)
 */
export interface ChannelAdapter {
  readonly channel: string;

  /** Parse raw incoming message into a normalized IncomingMessage */
  parseIncoming(raw: unknown): IncomingMessage;

  /** Format agent response for this channel */
  formatOutgoing(text: string, conversationId?: string): OutgoingMessage;

  /** Send formatted message to the channel */
  sendMessage(channelId: string, message: OutgoingMessage): Promise<void>;
}
