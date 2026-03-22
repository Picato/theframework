"use client";

import { useEffect, useState } from "react";
import { Plus, MessageSquare, Trash2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";

export interface ChatSession {
  id: string;
  title: string | null;
  knowledge_ids: string[];
  updated_at: string;
  messages: unknown[];
}

interface ChatHistoryProps {
  currentSessionId: string | null;
  onSelectSession: (session: ChatSession) => void;
  onNewChat: () => void;
  refreshTrigger?: number;
}

function relativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days = Math.floor(diff / 86_400_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

export function ChatHistory({
  currentSessionId,
  onSelectSession,
  onNewChat,
  refreshTrigger,
}: ChatHistoryProps): React.JSX.Element {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load(): Promise<void> {
      const supabase = createClient();
      const { data } = await supabase
        .from("chat_sessions")
        .select("id, title, knowledge_ids, updated_at, messages")
        .order("updated_at", { ascending: false })
        .limit(50);
      setSessions((data as ChatSession[]) ?? []);
      setLoading(false);
    }
    void load();
  }, [refreshTrigger]);

  async function deleteSession(e: React.MouseEvent, sessionId: string): Promise<void> {
    e.stopPropagation();
    const supabase = createClient();
    await supabase.from("chat_sessions").delete().eq("id", sessionId);
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-3">
        <Button onClick={onNewChat} className="w-full gap-2" size="sm">
          <Plus className="h-4 w-4" />
          New Chat
        </Button>
      </div>
      <Separator />
      <ScrollArea className="flex-1">
        <div className="p-2 flex flex-col gap-1">
          {loading ? (
            <div className="py-4 text-center text-xs text-muted-foreground">Loading…</div>
          ) : sessions.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <MessageSquare className="h-8 w-8 text-muted-foreground opacity-40" />
              <p className="text-xs text-muted-foreground">Start your first conversation</p>
            </div>
          ) : (
            sessions.map((session) => (
              <div
                key={session.id}
                className={cn(
                  "group relative flex flex-col gap-0.5 rounded-lg px-3 py-2.5 cursor-pointer transition-colors hover:bg-muted",
                  currentSessionId === session.id && "bg-muted"
                )}
                onClick={() => onSelectSession(session)}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium truncate">
                    {session.title ?? "New conversation"}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 shrink-0 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                    onClick={(e) => void deleteSession(e, session.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Clock className="h-3 w-3" />
                  <span>{relativeTime(session.updated_at)}</span>
                  {session.messages && Array.isArray(session.messages) && (
                    <Badge variant="outline" className="h-4 text-[10px] px-1 py-0 ml-auto">
                      {session.messages.length} msg
                    </Badge>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
