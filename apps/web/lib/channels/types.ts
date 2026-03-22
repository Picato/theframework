import type { AIResponse, IncomingMessage, OutgoingMessage } from "@/types";

export interface ChannelAdapter {
  readonly channel: string;
  parseIncoming(raw: unknown): IncomingMessage;
  formatOutgoing(response: AIResponse): OutgoingMessage;
  sendMessage(channelId: string, message: OutgoingMessage): Promise<void>;
}
