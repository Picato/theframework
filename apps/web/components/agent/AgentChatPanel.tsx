"use client";

import { useEffect, useRef, useState } from "react";
import { Send, Loader2, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AgentMessageBubble } from "./AgentMessageBubble";
import { useAgentChat } from "@/lib/agent/use-agent-chat";
import { getConversation } from "@/lib/agent/agent-api";
import type { ChatMessage } from "@/lib/agent/use-agent-chat";

interface AgentChatPanelProps {
  conversationId: string | null;
  onConversationCreated: (id: string) => void;
}

export function AgentChatPanel({
  conversationId,
  onConversationCreated,
}: AgentChatPanelProps): React.JSX.Element {
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  /**
   * Track conversation IDs that were created by *this* component during streaming.
   * When the parent propagates the new ID back as a prop, the useEffect below
   * must not reload history (the stream is still in progress and messages would
   * be wiped before they finish rendering).
   */
  const locallyCreatedRef = useRef(new Set<string>());

  function handleConversationCreated(id: string): void {
    locallyCreatedRef.current.add(id);
    onConversationCreated(id);
  }

  const { messages, status, error, sendMessage, setMessages } = useAgentChat({
    conversationId: conversationId ?? undefined,
    onConversationCreated: handleConversationCreated,
  });

  // Load existing conversation history when the user switches to a different conversation.
  // Skip if this conversation was just created by the current streaming session —
  // in that case the hook already has the live messages and reloading would wipe them.
  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }

    if (locallyCreatedRef.current.has(conversationId)) {
      // First time we see this locally-created ID coming back as a prop.
      // Remove it so that a future explicit re-select WILL reload history.
      locallyCreatedRef.current.delete(conversationId);
      return;
    }

    // Externally selected conversation — load full history from server
    setMessages([]);
    getConversation(conversationId)
      .then(({ messages: serverMessages }) => {
        const loaded: ChatMessage[] = serverMessages
          .filter((m) => m.content_type === "text" && m.text_content)
          .map((m) => ({
            id: m.id,
            role: m.sender_type === "user" ? "user" : "agent",
            content: m.text_content!,
            createdAt: new Date(m.created_at),
          }));
        setMessages(loaded);
      })
      .catch(console.error);
  }, [conversationId, setMessages]);

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const text = input.trim();
    if (!text || status === "streaming") return;
    setInput("");
    await sendMessage(text);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>): void {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit(e as unknown as React.FormEvent);
    }
  }

  const isEmpty = messages.length === 0;

  return (
    <div className="flex h-full flex-col">
      {/* Messages */}
      <ScrollArea className="flex-1">
        {isEmpty ? (
          <EmptyState />
        ) : (
          <div className="py-4 space-y-1">
            {messages.map((msg) => (
              <AgentMessageBubble key={msg.id} message={msg} />
            ))}
            <div ref={messagesEndRef} />
          </div>
        )}
      </ScrollArea>

      {/* Error banner */}
      {error && (
        <div className="mx-4 mb-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* Input */}
      <div className="border-t bg-background px-4 py-3">
        <form onSubmit={(e) => { void handleSubmit(e); }} className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Message your agent... (Enter to send, Shift+Enter for new line)"
            className="min-h-[44px] max-h-36 resize-none text-sm"
            rows={1}
            disabled={status === "streaming"}
          />
          <Button
            type="submit"
            size="icon"
            disabled={!input.trim() || status === "streaming"}
            className="h-11 w-11 shrink-0"
          >
            {status === "streaming" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span className="sr-only">Send</span>
          </Button>
        </form>
      </div>
    </div>
  );
}

function EmptyState(): React.JSX.Element {
  return (
    <div className="flex h-full items-center justify-center py-24">
      <div className="flex flex-col items-center gap-4 text-center max-w-sm px-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
          <Bot className="h-7 w-7 text-muted-foreground" />
        </div>
        <div className="space-y-1">
          <p className="font-medium text-sm">Your Personal Agent</p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Ask anything. Your agent can search the knowledge base, browse the web, and remember
            important context across conversations.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2 text-xs">
          {["Summarize recent docs", "Search knowledge base", "Remember my preferences"].map(
            (hint) => (
              <span
                key={hint}
                className="rounded-full border px-2.5 py-1 text-muted-foreground"
              >
                {hint}
              </span>
            )
          )}
        </div>
      </div>
    </div>
  );
}
