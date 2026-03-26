export type SenderType = "user" | "agent" | "tool";
export type ContentType = "text" | "tool_call" | "tool_result";
export type ConversationChannel = "web" | "telegram" | "whatsapp" | "slack";
export type ConversationStatus = "active" | "archived";

export interface AgentConversation {
  id: string;
  agent_id: string;
  user_id: string;
  channel: ConversationChannel;
  channel_chat_id: string | null;
  title: string | null;
  status: ConversationStatus;
  created_at: string;
  updated_at: string;
}

export interface AgentMessage {
  id: string;
  conversation_id: string;
  sender_type: SenderType;
  sender_id: string | null;
  content_type: ContentType;
  text_content: string | null;
  structured_data: Record<string, unknown>;
  created_at: string;
}

export interface ConversationWithMessages extends AgentConversation {
  messages: AgentMessage[];
}

// SSE event types streamed to the web client
export type SSEEventType = "text_delta" | "tool_call" | "tool_result" | "done" | "error";

export interface SSEEvent {
  type: SSEEventType;
  data: unknown;
}
