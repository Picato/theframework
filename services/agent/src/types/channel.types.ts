export interface IncomingMessage {
  channel: "web" | "telegram";
  channelChatId: string;   // web: conversation_id or "new"; telegram: chat_id
  userId: string;           // internal user UUID
  text: string;
  conversationId?: string;  // if resuming an existing conversation
  raw: unknown;
}

export interface OutgoingMessage {
  text: string;
  parseMode?: "Markdown" | "HTML" | "MarkdownV2";
  conversationId?: string;
}
