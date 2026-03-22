"use client";

import { useState, useRef, useEffect } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage, type TextUIPart } from "ai";
import { PanelRight, PanelRightClose, History, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { KnowledgeSelector } from "./knowledge-selector";
import { ChatMessage, type ChatMessageData } from "./chat-message";
import { ChatInput } from "./chat-input";
import { ChatHistory, type ChatSession } from "./chat-history";
import { CitationsPanel } from "./citations-panel";
import type { Citation } from "./citation-card";
import { createClient } from "@/lib/supabase/client";

interface StoredMessage {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
}

function getTextFromUIMessage(message: UIMessage): string {
  return message.parts
    .filter((p): p is TextUIPart => p.type === "text")
    .map((p) => p.text)
    .join("");
}

export function ChatLayout(): React.JSX.Element {
  const [selectedKnowledgeIds, setSelectedKnowledgeIds] = useState<string[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [showCitations, setShowCitations] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [highlightedCitationIndex, setHighlightedCitationIndex] = useState<number | null>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [inputValue, setInputValue] = useState("");
  // Citations keyed by message id
  const [citationsMap, setCitationsMap] = useState<Record<string, Citation[]>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Refs so the transport closure always reads the latest values
  const knowledgeIdsRef = useRef<string[]>(selectedKnowledgeIds);
  knowledgeIdsRef.current = selectedKnowledgeIds;
  const sessionIdRef = useRef<string | null>(currentSessionId);
  sessionIdRef.current = currentSessionId;
  // Pending citation fetch: message ID that needs citations once session ID is known
  const pendingCitationMessageRef = useRef<string | null>(null);

  const { messages, sendMessage, status, setMessages } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
      prepareSendMessagesRequest: ({ messages: uiMessages }) => ({
        body: {
          messages: uiMessages.map((m) => ({
            role: m.role,
            content: getTextFromUIMessage(m),
          })),
          knowledgeIds: knowledgeIdsRef.current,
          chatSessionId: sessionIdRef.current,
        },
      }),
    }),
    onFinish: async ({ message }) => {
      // After assistant responds, fetch citations from saved session.
      // Use ref — the closure captures the initial state (null), not the live value.
      setHistoryRefresh((n) => n + 1);
      if (sessionIdRef.current) {
        await fetchAndSetCitations(message.id, sessionIdRef.current);
      } else {
        // First message: session hasn't been created yet on the client.
        // Store the message ID; the useEffect below will fetch citations
        // once the session ID is discovered.
        pendingCitationMessageRef.current = message.id;
      }
    },
  });

  async function fetchAndSetCitations(messageId: string, sessionId: string): Promise<void> {
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("chat_sessions")
        .select("messages")
        .eq("id", sessionId)
        .single();

      if (data?.messages) {
        const stored = data.messages as StoredMessage[];
        const lastAssistant = [...stored].reverse().find((m) => m.role === "assistant");
        if (lastAssistant?.citations) {
          setCitationsMap((prev) => ({ ...prev, [messageId]: lastAssistant.citations! }));
        }
      }
    } catch {
      // Citations not critical
    }
  }

  // After the first exchange, discover the newly created session ID and
  // fetch any citations that were pending (couldn't be fetched in onFinish
  // because the session didn't exist on the client yet).
  useEffect(() => {
    if (historyRefresh > 0 && !currentSessionId) {
      const supabase = createClient();
      void supabase
        .from("chat_sessions")
        .select("id")
        .order("created_at", { ascending: false })
        .limit(1)
        .then(({ data }) => {
          if (data?.[0]?.id) {
            const newSessionId = data[0].id as string;
            sessionIdRef.current = newSessionId;
            setCurrentSessionId(newSessionId);
            // Flush pending citation fetch now that we have the session ID
            if (pendingCitationMessageRef.current) {
              void fetchAndSetCitations(pendingCitationMessageRef.current, newSessionId);
              pendingCitationMessageRef.current = null;
            }
          }
        });
    }
  }, [historyRefresh, currentSessionId]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Build display messages with citations
  const displayMessages: ChatMessageData[] = messages.map((m, i) => {
    const isAssistant = m.role === "assistant";
    const isLastMessage = i === messages.length - 1;
    const isStreaming = isLastMessage && isAssistant && status === "streaming";

    return {
      id: m.id,
      role: m.role as "user" | "assistant",
      content: getTextFromUIMessage(m),
      citations: isAssistant ? (citationsMap[m.id] ?? []) : undefined,
      isStreaming,
    };
  });

  // Citations for the last assistant message
  const lastAssistant = [...displayMessages].reverse().find((m) => m.role === "assistant");
  const currentCitations = lastAssistant?.citations ?? [];

  const isLoading = status === "streaming" || status === "submitted";

  function handleNewChat(): void {
    setMessages([]);
    setCurrentSessionId(null);
    setSelectedKnowledgeIds([]);
    setHighlightedCitationIndex(null);
    setCitationsMap({});
    setShowHistory(false);
  }

  function handleSelectSession(session: ChatSession): void {
    setCurrentSessionId(session.id);
    setSelectedKnowledgeIds(session.knowledge_ids);

    // Restore messages from session as UIMessages
    const stored = (session.messages as StoredMessage[]) ?? [];
    const restoredMessages: UIMessage[] = stored.map((m, i) => ({
      id: `restored-${session.id}-${i}`,
      role: m.role as "user" | "assistant",
      parts: [{ type: "text" as const, text: m.content }],
      metadata: undefined,
    }));
    setMessages(restoredMessages);

    // Restore citations
    const newCitationsMap: Record<string, Citation[]> = {};
    stored.forEach((m, i) => {
      if (m.role === "assistant" && m.citations?.length) {
        newCitationsMap[`restored-${session.id}-${i}`] = m.citations;
      }
    });
    setCitationsMap(newCitationsMap);
    setShowHistory(false);
  }

  function handleCitationHighlight(index: number): void {
    setShowCitations(true);
    setHighlightedCitationIndex(index === highlightedCitationIndex ? null : index);
  }

  async function handleSend(): Promise<void> {
    if (!inputValue.trim() || isLoading) return;
    const text = inputValue;
    setInputValue("");
    await sendMessage({ text });
  }

  const noKnowledgeSelected = selectedKnowledgeIds.length === 0;

  return (
    <div className="flex h-full overflow-hidden">
      {/* History sidebar */}
      {showHistory && (
        <div className="w-64 border-r flex flex-col shrink-0">
          <div className="flex items-center justify-between px-3 py-3 border-b">
            <span className="text-sm font-semibold">Chat History</span>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setShowHistory(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>
          <ChatHistory
            currentSessionId={currentSessionId}
            onSelectSession={handleSelectSession}
            onNewChat={handleNewChat}
            refreshTrigger={historyRefresh}
          />
        </div>
      )}

      {/* Main chat area */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center gap-2 px-4 py-2.5 border-b bg-background shrink-0 flex-wrap">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={() => setShowHistory((v) => !v)}
            title="Chat history"
          >
            <History className="h-4 w-4" />
          </Button>
          <Separator orientation="vertical" className="h-5" />
          <KnowledgeSelector
            selectedIds={selectedKnowledgeIds}
            onChange={setSelectedKnowledgeIds}
          />
          <div className="ml-auto flex items-center gap-1">
            {isLoading && (
              <Badge variant="secondary" className="text-xs animate-pulse">
                {status === "submitted" ? "Thinking…" : "Streaming…"}
              </Badge>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 hidden md:flex"
              onClick={() => setShowCitations((v) => !v)}
              title={showCitations ? "Hide citations panel" : "Show citations panel"}
            >
              {showCitations ? (
                <PanelRightClose className="h-4 w-4" />
              ) : (
                <PanelRight className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        {/* Messages */}
        <ScrollArea className="flex-1">
          <div className="py-4">
            {displayMessages.length === 0 ? (
              <div className="flex flex-col items-center gap-4 py-16 text-center px-4">
                <div className="h-14 w-14 rounded-2xl bg-muted flex items-center justify-center text-2xl">
                  💬
                </div>
                {noKnowledgeSelected ? (
                  <>
                    <p className="font-medium">Select a knowledge base to start chatting</p>
                    <p className="text-sm text-muted-foreground max-w-xs">
                      Use the knowledge selector above to choose which documents to chat with.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-medium">Ask anything about your documents</p>
                    <p className="text-sm text-muted-foreground max-w-xs">
                      Your question will search across the selected knowledge bases and generate a cited response.
                    </p>
                  </>
                )}
              </div>
            ) : (
              displayMessages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  onCitationClick={handleCitationHighlight}
                />
              ))
            )}
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        <ChatInput
          value={inputValue}
          onChange={setInputValue}
          onSubmit={() => void handleSend()}
          disabled={isLoading || noKnowledgeSelected}
          placeholder={
            noKnowledgeSelected
              ? "Select a knowledge base first…"
              : "Ask a question about your documents…"
          }
        />
      </div>

      {/* Citations panel */}
      {showCitations && (
        <div className="hidden md:flex w-80 shrink-0 flex-col overflow-hidden">
          <CitationsPanel
            citations={currentCitations}
            highlightedIndex={highlightedCitationIndex}
            onHighlight={handleCitationHighlight}
          />
        </div>
      )}
    </div>
  );
}
