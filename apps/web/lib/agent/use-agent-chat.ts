"use client";

import { useState, useCallback, useRef } from "react";

export type MessageRole = "user" | "agent";

export interface ToolCallData {
  tool_name: string;
  args: unknown;
  result?: unknown;
}

export interface ChatMessage {
  id: string;
  role: MessageRole | "tool";
  content: string;
  toolCall?: ToolCallData;
  isStreaming?: boolean;
  createdAt: Date;
}

export type ChatStatus = "idle" | "streaming" | "error";

interface UseAgentChatOptions {
  conversationId?: string;
  onConversationCreated?: (id: string) => void;
}

interface UseAgentChatReturn {
  messages: ChatMessage[];
  status: ChatStatus;
  error: string | null;
  conversationId: string | null;
  sendMessage: (text: string) => Promise<void>;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
}

let msgCounter = 0;
function nextId(): string {
  return `msg-${++msgCounter}-${Date.now()}`;
}

/**
 * Hook for streaming agent chat via SSE.
 * Parses text_delta, tool_call, tool_result, done, error events.
 */
export function useAgentChat(options: UseAgentChatOptions = {}): UseAgentChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<ChatStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(
    options.conversationId ?? null
  );

  const conversationIdRef = useRef<string | null>(conversationId);
  conversationIdRef.current = conversationId;

  const sendMessage = useCallback(
    async (text: string) => {
      if (status === "streaming") return;

      setError(null);
      setStatus("streaming");

      // Add user message optimistically
      const userMsg: ChatMessage = {
        id: nextId(),
        role: "user",
        content: text,
        createdAt: new Date(),
      };

      // Placeholder for streaming assistant response
      const assistantMsgId = nextId();
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: "agent",
        content: "",
        isStreaming: true,
        createdAt: new Date(),
      };

      setMessages((prev) => [...prev, userMsg, assistantMsg]);

      try {
        const response = await fetch("/api/agent/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            conversation_id: conversationIdRef.current ?? undefined,
          }),
        });

        if (!response.ok) {
          throw new Error(`Request failed: ${response.status}`);
        }

        // Capture conversation ID from header (first response)
        const newConvId = response.headers.get("x-conversation-id");
        if (newConvId && !conversationIdRef.current) {
          conversationIdRef.current = newConvId;
          setConversationId(newConvId);
          options.onConversationCreated?.(newConvId);
        }

        const reader = response.body?.getReader();
        if (!reader) throw new Error("No response body");

        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (!raw) continue;

            try {
              const event = JSON.parse(raw) as {
                type: string;
                data: unknown;
              };
              handleEvent(event, assistantMsgId, setMessages, setConversationId, options);
            } catch {
              // Skip malformed SSE line
            }
          }
        }

        setStatus("idle");
        // Mark assistant message as done streaming
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, isStreaming: false } : m))
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "An error occurred";
        setError(msg);
        setStatus("error");
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, isStreaming: false, content: m.content || "Sorry, an error occurred." }
              : m
          )
        );
      }
    },
    [status, options]
  );

  return { messages, status, error, conversationId, sendMessage, setMessages };
}

function handleEvent(
  event: { type: string; data: unknown },
  assistantMsgId: string,
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>,
  setConversationId: React.Dispatch<React.SetStateAction<string | null>>,
  options: UseAgentChatOptions
): void {
  switch (event.type) {
    case "text_delta": {
      const delta = (event.data as { delta: string }).delta;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId ? { ...m, content: m.content + delta } : m
        )
      );
      break;
    }

    case "tool_call": {
      const toolData = event.data as ToolCallData;
      const toolMsg: ChatMessage = {
        id: nextId(),
        role: "tool",
        content: `Using ${toolData.tool_name}...`,
        toolCall: toolData,
        createdAt: new Date(),
      };
      setMessages((prev) => {
        const assistantIdx = prev.findIndex((m) => m.id === assistantMsgId);
        if (assistantIdx === -1) return [...prev, toolMsg];
        const next = [...prev];
        next.splice(assistantIdx, 0, toolMsg);
        return next;
      });
      break;
    }

    case "tool_result": {
      const resultData = event.data as { tool_name: string; result: unknown };
      setMessages((prev) =>
        prev.map((m) =>
          m.role === "tool" && m.toolCall?.tool_name === resultData.tool_name && !m.toolCall.result
            ? { ...m, toolCall: { ...m.toolCall!, result: resultData.result } }
            : m
        )
      );
      break;
    }

    case "done": {
      const doneData = event.data as { conversation_id?: string };
      if (doneData.conversation_id) {
        setConversationId(doneData.conversation_id);
        options.onConversationCreated?.(doneData.conversation_id);
      }
      break;
    }

    case "error": {
      const errData = event.data as { message: string };
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? { ...m, isStreaming: false, content: `Error: ${errData.message}` }
            : m
        )
      );
      break;
    }
  }
}
