import Link from "next/link";
import { Header } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, BookOpen, FileText, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

interface KnowledgeItem {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  doc_count: number;
  ready_count: number;
}

export default async function KnowledgePage(): Promise<React.JSX.Element> {
  const supabase = await createClient();

  // Fetch knowledges accessible to the current user (via RLS)
  const { data: knowledges } = await supabase
    .from("knowledges")
    .select("id, name, description, created_at")
    .order("created_at", { ascending: false });

  // For each knowledge, count linked documents
  const items: KnowledgeItem[] = await Promise.all(
    (knowledges ?? []).map(async (k: { id: string; name: string; description: string | null; created_at: string }) => {
      const { data: links } = await supabase
        .from("document_knowledges")
        .select("document_id")
        .eq("knowledge_id", k.id);

      const docIds = (links ?? []).map((l: { document_id: string }) => l.document_id);
      let readyCount = 0;

      if (docIds.length > 0) {
        const { count } = await supabase
          .from("documents")
          .select("id", { count: "exact", head: true })
          .in("id", docIds)
          .eq("status", "ready");
        readyCount = count ?? 0;
      }

      return {
        ...k,
        doc_count: docIds.length,
        ready_count: readyCount,
      };
    })
  );

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header title="Knowledge Base" description="Manage your document collections">
        <Button size="sm" asChild>
          <Link href="/admin/knowledges">
            <Plus className="h-4 w-4" />
            New Knowledge Base
          </Link>
        </Button>
      </Header>

      <div className="flex-1 overflow-auto p-6">
        {items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
              <BookOpen className="h-8 w-8 text-muted-foreground" />
            </div>
            <div>
              <p className="font-medium">No knowledge bases yet</p>
              <p className="text-sm text-muted-foreground">
                Ask an admin to create a knowledge base and grant your group access.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <Link key={item.id} href={`/knowledge/${item.id}`} className="group block">
                <Card className="h-full transition-colors hover:border-primary/50">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base leading-snug">{item.name}</CardTitle>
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
                      {item.ready_count > 0 && (
                        <Badge variant="secondary" className="text-xs">
                          {item.ready_count} ready
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
