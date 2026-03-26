"use client";

import { useEffect, useState } from "react";
import { Brain, Trash2, Tag, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { listMemory, deleteMemory, type AgentMemoryEntry } from "@/lib/agent/agent-api";

export function AgentMemoryPanel(): React.JSX.Element {
  const [entries, setEntries] = useState<AgentMemoryEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function loadMemory(): Promise<void> {
    setLoading(true);
    try {
      const result = await listMemory(20, 0);
      setEntries(result.entries);
      setTotal(result.total);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMemory();
  }, []);

  async function handleDelete(memoryId: string): Promise<void> {
    setDeleting(memoryId);
    try {
      await deleteMemory(memoryId);
      setEntries((prev) => prev.filter((e) => e.id !== memoryId));
      setTotal((t) => t - 1);
    } catch (err) {
      console.error(err);
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b">
        <div className="flex items-center gap-2">
          <Brain className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">Memory</span>
          {total > 0 && (
            <Badge variant="secondary" className="text-xs">
              {total}
            </Badge>
          )}
        </div>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => void loadMemory()}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span className="sr-only">Refresh</span>
        </Button>
      </div>

      <ScrollArea className="flex-1">
        {loading ? (
          <div className="space-y-2 p-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-16 rounded-lg bg-muted animate-pulse" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-8 text-center">
            <Brain className="h-8 w-8 text-muted-foreground/30" />
            <p className="text-sm text-muted-foreground">No memories yet</p>
            <p className="text-xs text-muted-foreground/60">
              Your agent will remember important context from your conversations
            </p>
          </div>
        ) : (
          <div className="space-y-2 p-4">
            {entries.map((entry) => (
              <MemoryCard
                key={entry.id}
                entry={entry}
                isDeleting={deleting === entry.id}
                onDelete={() => void handleDelete(entry.id)}
              />
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}

interface MemoryCardProps {
  entry: AgentMemoryEntry;
  isDeleting: boolean;
  onDelete: () => void;
}

function MemoryCard({ entry, isDeleting, onDelete }: MemoryCardProps): React.JSX.Element {
  return (
    <div className="group rounded-lg border bg-card p-3 text-sm">
      <div className="flex items-start gap-2">
        <p className="flex-1 leading-relaxed text-foreground">{entry.content}</p>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity hover:text-destructive"
          onClick={onDelete}
          disabled={isDeleting}
        >
          <Trash2 className="h-3 w-3" />
          <span className="sr-only">Delete</span>
        </Button>
      </div>

      <div className="mt-2 flex items-center gap-2 flex-wrap">
        {entry.tags.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap">
            <Tag className="h-3 w-3 text-muted-foreground" />
            {entry.tags.map((tag) => (
              <Badge key={tag} variant="outline" className="text-[10px] px-1.5 py-0">
                {tag}
              </Badge>
            ))}
          </div>
        )}
        <span className="ml-auto text-[10px] text-muted-foreground">{entry.date}</span>
      </div>
    </div>
  );
}
