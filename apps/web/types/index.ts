export interface User {
  id: string;
  email: string;
  name: string | null;
  role: "admin" | "member";
  created_at: string;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
}

export interface Knowledge {
  id: string;
  name: string;
  description: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Document {
  id: string;
  filename: string;
  content_type: string | null;
  file_path: string | null;
  status: "pending" | "processing" | "ready" | "error";
  uploaded_by: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface DocumentChunk {
  id: string;
  document_id: string;
  chunk_index: number;
  content: string;
  metadata: Record<string, unknown>;
  embedding: number[] | null;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  citations?: Citation[];
}

export interface Citation {
  document_id: string;
  document_name: string;
  chunk_index: number;
  content: string;
}

export interface AIResponse {
  content: string;
  citations?: Citation[];
}

export interface IncomingMessage {
  channel: string;
  channelId: string;
  userId: string;
  text: string;
  raw: unknown;
}

export interface OutgoingMessage {
  text: string;
  parseMode?: "HTML" | "Markdown";
}
