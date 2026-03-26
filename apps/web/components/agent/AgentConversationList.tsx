"use client";

import { useEffect, useState } from "react";
import { MessageSquare, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { listConversations, deleteConversation, type AgentConversation } from "@/lib/agent/agent-api";

interface AgentConversationListProps {
  activeConversationId: string | null;
  onSelect: (conversationId: string) => void;
  onNew: () => void;
  refreshTrigger?: number;
}

export function AgentConversationList({
  activeConversationId,
  onSelect,
  onNew,
  refreshTrigger = 0,
}: AgentConversationListProps): React.JSX.Element {
  const [conversations, setConversations] = useState<AgentConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [serviceDown, setServiceDown] = useState(false);

  useEffect(() => {
    setLoading(true);
    setServiceDown(false);
    listConversations()
      .then(setConversations)
      .catch(() => setServiceDown(true))
      .finally(() => setLoading(false));
  }, [refreshTrigger]);

  async function handleDelete(e: React.MouseEvent, conversationId: string): Promise<void> {
    e.stopPropagation();
    await deleteConversation(conversationId);
    setConversations((prev) => prev.filter((c) => c.id !== conversationId));
    if (activeConversationId === conversationId) onNew();
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-3 py-2 border-b">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Conversations
        </span>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onNew}>
          <Plus className="h-3.5 w-3.5" />
          <span className="sr-only">New conversation</span>
        </Button>
      </div>

      <ScrollArea className="flex-1">
        {loading ? (
          <div className="space-y-1 p-2">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-9 rounded-md bg-muted animate-pulse" />
            ))}
          </div>
        ) : serviceDown ? (
          <div className="flex flex-col items-center justify-center gap-2 p-6 text-center">
            <MessageSquare className="h-6 w-6 text-muted-foreground/40" />
            <p className="text-xs text-muted-foreground">Agent service offline</p>
            <p className="text-[10px] text-muted-foreground/60">Start the agent service to continue</p>
          </div>
        ) : conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-6 text-center">
            <MessageSquare className="h-6 w-6 text-muted-foreground/40" />
            <p className="text-xs text-muted-foreground">No conversations yet</p>
          </div>
        ) : (
          <div className="space-y-0.5 p-1">
            {conversations.map((conv) => (
              <ConversationItem
                key={conv.id}
                conversation={conv}
                isActive={conv.id === activeConversationId}
                onSelect={() => onSelect(conv.id)}
                onDelete={(e) => handleDelete(e, conv.id)}
              />
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

interface ConversationItemProps {
  conversation: AgentConversation;
  isActive: boolean;
  onSelect: () => void;
  onDelete: (e: React.MouseEvent) => void;
}

function ConversationItem({
  conversation,
  isActive,
  onSelect,
  onDelete,
}: ConversationItemProps): React.JSX.Element {
  return (
    // div + role="button" avoids the button-in-button HTML violation
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => e.key === "Enter" && onSelect()}
      className={cn(
        "group flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
        isActive
          ? "bg-accent text-accent-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      <MessageSquare className="h-3.5 w-3.5 shrink-0" />
      <span className="flex-1 truncate text-xs">
        {conversation.title ?? "New conversation"}
      </span>
      <button
        type="button"
        onClick={onDelete}
        className={cn(
          "invisible shrink-0 rounded p-0.5 hover:text-destructive group-hover:visible",
          isActive && "visible"
        )}
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  );
}
