"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Header } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Plus, BookOpen, FileText, ChevronRight, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

interface KnowledgeItem {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  created_by: string | null;
  doc_count: number;
}

export default function KnowledgePage(): React.JSX.Element {
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchKnowledges = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("knowledges")
      .select("id, name, description, created_at, created_by")
      .order("created_at", { ascending: false });

    if (!data) { setLoading(false); return; }

    const withCounts = await Promise.all(
      data.map(async (k) => {
        const { count } = await supabase
          .from("document_knowledges")
          .select("document_id", { count: "exact", head: true })
          .eq("knowledge_id", k.id);
        return { ...k, doc_count: count ?? 0 };
      })
    );

    setItems(withCounts as KnowledgeItem[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
    void fetchKnowledges();
  }, [fetchKnowledges]);

  async function handleCreate(): Promise<void> {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/knowledges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), description: newDescription.trim() || undefined }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to create");

      toast.success(`"${newName}" created`);
      setShowCreate(false);
      setNewName("");
      setNewDescription("");
      await fetchKnowledges();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: string, name: string): Promise<void> {
    if (!confirm(`Delete "${name}"?\n\nThis will remove the knowledge base and all its document links. Documents themselves are not deleted.`)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/knowledges/${id}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Failed to delete");

      toast.success(`"${name}" deleted`);
      await fetchKnowledges();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header title="Knowledge Base" description="Manage your document collections">
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4" />
          New Knowledge Base
        </Button>
      </Header>

      <div className="flex-1 overflow-auto p-6">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
              <BookOpen className="h-8 w-8 text-muted-foreground" />
            </div>
            <div>
              <p className="font-medium">No knowledge bases yet</p>
              <p className="text-sm text-muted-foreground">
                Create your first knowledge base to start uploading documents.
              </p>
            </div>
            <Button onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4" />
              New Knowledge Base
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const isOwner = item.created_by === userId;
              return (
                <div key={item.id} className="relative group">
                  <Link href={`/knowledge/${item.id}`} className="block">
                    <Card className="h-full transition-colors hover:border-primary/50">
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-base leading-snug pr-6">{item.name}</CardTitle>
                          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                        </div>
                        {item.description && (
                          <CardDescription className="line-clamp-2">{item.description}</CardDescription>
                        )}
                      </CardHeader>
                      <CardContent className="pt-0">
                        <div className="flex items-center gap-2">
                          <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="text-xs text-muted-foreground">
                            {item.doc_count} document{item.doc_count !== 1 ? "s" : ""}
                          </span>
                          {isOwner && (
                            <Badge variant="outline" className="text-[10px] ml-auto">
                              owner
                            </Badge>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </Link>

                  {/* Delete button — only shown for owner, floats over the card */}
                  {isOwner && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="absolute top-2 right-2 z-10 h-7 w-7 p-0 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      onClick={(e) => { e.preventDefault(); void handleDelete(item.id, item.name); }}
                      disabled={deletingId === item.id}
                      title="Delete knowledge base"
                    >
                      {deletingId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Knowledge Base</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kb-name">Name</Label>
              <Input
                id="kb-name"
                placeholder="e.g. HR Policies"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) void handleCreate(); }}
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="kb-desc">
                Description <span className="text-muted-foreground font-normal">(optional)</span>
              </Label>
              <Textarea
                id="kb-desc"
                placeholder="What kind of documents does this contain?"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                rows={3}
                className="resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)} disabled={creating}>
              Cancel
            </Button>
            <Button onClick={() => void handleCreate()} disabled={!newName.trim() || creating}>
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
