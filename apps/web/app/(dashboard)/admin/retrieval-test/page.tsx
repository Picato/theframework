"use client";

import { useState, useEffect } from "react";
import { Search, Loader2, ChevronDown, ChevronUp, FlaskConical } from "lucide-react";
import { Header } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface Knowledge {
  id: string;
  name: string;
}

interface ChunkResult {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  document_id: string;
  filename: string;
  similarity: number;
  rrf_score?: number;
}

interface TestResult {
  query: string;
  mode: string;
  threshold: number;
  embed_ms: number;
  search_ms: number;
  total_returned: number;
  results: ChunkResult[];
}

function ChunkCard({ chunk, index }: { chunk: ChunkResult; index: number }): React.JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const meta = chunk.metadata as {
    type?: string;
    page_number?: number;
    chunk_index?: number;
  };

  return (
    <Card className="border">
      <CardHeader className="pb-2 pt-3 px-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Badge variant="outline" className="shrink-0 font-mono text-xs">
              #{index + 1}
            </Badge>
            <span className="text-sm font-medium truncate">{chunk.filename}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {chunk.rrf_score !== undefined && (
              <Badge variant="secondary" className="text-xs font-mono">
                RRF {chunk.rrf_score.toFixed(4)}
              </Badge>
            )}
            <Badge
              className={cn(
                "text-xs font-mono",
                chunk.similarity >= 0.6
                  ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
                  : chunk.similarity >= 0.4
                  ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200"
                  : "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200"
              )}
            >
              sim {chunk.similarity.toFixed(3)}
            </Badge>
          </div>
        </div>

        {/* Metadata row */}
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {meta.page_number && (
            <Badge variant="outline" className="text-[11px]">
              Page {meta.page_number}
            </Badge>
          )}
          {meta.chunk_index !== undefined && (
            <Badge variant="outline" className="text-[11px]">
              Chunk {meta.chunk_index}
            </Badge>
          )}
          {meta.type && meta.type !== "text" && (
            <Badge variant="outline" className="text-[11px]">
              {meta.type}
            </Badge>
          )}
          <Badge variant="outline" className="text-[11px] font-mono opacity-60">
            {chunk.id.slice(0, 8)}…
          </Badge>
        </div>
      </CardHeader>

      <Separator />

      <CardContent className="px-4 py-3">
        <p
          className={cn(
            "text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap",
            !expanded && "line-clamp-4"
          )}
        >
          {chunk.content}
        </p>
        {chunk.content.length > 300 && (
          <button
            className="mt-1.5 flex items-center gap-1 text-xs text-primary hover:underline"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3 w-3" /> Show less
              </>
            ) : (
              <>
                <ChevronDown className="h-3 w-3" /> Show full chunk ({chunk.content.length} chars)
              </>
            )}
          </button>
        )}
      </CardContent>
    </Card>
  );
}

export default function RetrievalTestPage(): React.JSX.Element {
  const [knowledges, setKnowledges] = useState<Knowledge[]>([]);
  const [selectedKnowledgeIds, setSelectedKnowledgeIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"hybrid" | "vector">("hybrid");
  const [threshold, setThreshold] = useState("0.3");
  const [limit, setLimit] = useState("10");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .from("knowledges")
      .select("id, name")
      .order("name")
      .then(({ data }) => setKnowledges(data ?? []));
  }, []);

  function toggleKnowledge(id: string): void {
    setSelectedKnowledgeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleSearch(): Promise<void> {
    if (!query.trim() || selectedKnowledgeIds.length === 0) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/retrieval-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: query.trim(),
          knowledgeIds: selectedKnowledgeIds,
          mode,
          threshold: parseFloat(threshold) || 0.3,
          limit: parseInt(limit) || 10,
        }),
      });

      const data = (await res.json()) as TestResult & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Search failed");
      } else {
        setResult(data);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header
        title="Retrieval Test"
        description="Test and tune RAG retrieval quality"
      />

      <div className="flex flex-1 overflow-hidden">
        {/* ── Left panel: controls ── */}
        <div className="w-80 shrink-0 border-r flex flex-col">
          <ScrollArea className="flex-1">
            <div className="p-4 flex flex-col gap-5">

              {/* Query */}
              <div className="flex flex-col gap-1.5">
                <Label>Query</Label>
                <Textarea
                  placeholder="Type a question to test retrieval…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  rows={4}
                  className="resize-none text-sm"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void handleSearch();
                  }}
                />
                <p className="text-[11px] text-muted-foreground">Cmd+Enter to search</p>
              </div>

              {/* Knowledge bases */}
              <div className="flex flex-col gap-1.5">
                <Label>Knowledge Bases</Label>
                <div className="flex flex-col gap-1">
                  {knowledges.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No knowledge bases found</p>
                  ) : (
                    knowledges.map((k) => {
                      const selected = selectedKnowledgeIds.includes(k.id);
                      return (
                        <button
                          key={k.id}
                          onClick={() => toggleKnowledge(k.id)}
                          className={cn(
                            "flex items-center gap-2 rounded-md border px-3 py-2 text-sm text-left transition-colors",
                            selected
                              ? "border-primary bg-primary/5 text-primary"
                              : "hover:bg-muted"
                          )}
                        >
                          <div
                            className={cn(
                              "h-3.5 w-3.5 rounded-sm border shrink-0",
                              selected && "bg-primary border-primary"
                            )}
                          />
                          {k.name}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Mode */}
              <div className="flex flex-col gap-1.5">
                <Label>Search Mode</Label>
                <Select value={mode} onValueChange={(v) => setMode(v as "hybrid" | "vector")}>
                  <SelectTrigger className="text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hybrid">Hybrid (Vector + Full-text RRF)</SelectItem>
                    <SelectItem value="vector">Vector only</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  Hybrid combines semantic + keyword search via Reciprocal Rank Fusion
                </p>
              </div>

              {/* Threshold */}
              <div className="flex flex-col gap-1.5">
                <Label>
                  Similarity Threshold
                  <span className="ml-1.5 font-mono text-muted-foreground">{threshold}</span>
                </Label>
                <Input
                  type="number"
                  min="0"
                  max="1"
                  step="0.05"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  className="text-sm"
                />
                <p className="text-[11px] text-muted-foreground">
                  0.0 = return everything · 0.5 = strict · try 0.2–0.4 for best results
                </p>
              </div>

              {/* Limit */}
              <div className="flex flex-col gap-1.5">
                <Label>
                  Max Results
                  <span className="ml-1.5 font-mono text-muted-foreground">{limit}</span>
                </Label>
                <Input
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  className="text-sm"
                />
              </div>

            </div>
          </ScrollArea>

          <div className="p-4 border-t">
            <Button
              className="w-full gap-2"
              onClick={() => void handleSearch()}
              disabled={loading || !query.trim() || selectedKnowledgeIds.length === 0}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              {loading ? "Searching…" : "Run Search"}
            </Button>
          </div>
        </div>

        {/* ── Right panel: results ── */}
        <ScrollArea className="flex-1">
          <div className="p-6">
            {error && (
              <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
                {error}
              </div>
            )}

            {!result && !loading && !error && (
              <div className="flex flex-col items-center gap-3 py-20 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
                  <FlaskConical className="h-6 w-6 text-muted-foreground" />
                </div>
                <p className="font-medium">Configure and run a search</p>
                <p className="text-sm text-muted-foreground max-w-xs">
                  Select a knowledge base, enter a query, and click Run Search to see which chunks are retrieved.
                </p>
              </div>
            )}

            {result && (
              <div className="flex flex-col gap-4">
                {/* Summary bar */}
                <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 px-4 py-3">
                  <div className="flex flex-col">
                    <span className="text-xs text-muted-foreground">Results</span>
                    <span className="text-lg font-bold">{result.total_returned}</span>
                  </div>
                  <Separator orientation="vertical" className="h-8" />
                  <div className="flex flex-col">
                    <span className="text-xs text-muted-foreground">Mode</span>
                    <span className="text-sm font-medium capitalize">{result.mode}</span>
                  </div>
                  <Separator orientation="vertical" className="h-8" />
                  <div className="flex flex-col">
                    <span className="text-xs text-muted-foreground">Threshold</span>
                    <span className="text-sm font-mono">{result.threshold}</span>
                  </div>
                  <Separator orientation="vertical" className="h-8" />
                  <div className="flex flex-col">
                    <span className="text-xs text-muted-foreground">Embed</span>
                    <span className="text-sm font-mono">{result.embed_ms}ms</span>
                  </div>
                  <Separator orientation="vertical" className="h-8" />
                  <div className="flex flex-col">
                    <span className="text-xs text-muted-foreground">Search</span>
                    <span className="text-sm font-mono">{result.search_ms}ms</span>
                  </div>
                  <div className="ml-auto">
                    <Badge variant="outline" className="text-xs">
                      Query: "{result.query.slice(0, 50)}{result.query.length > 50 ? "…" : ""}"
                    </Badge>
                  </div>
                </div>

                {result.total_returned === 0 ? (
                  <div className="rounded-lg border border-dashed p-8 text-center">
                    <p className="font-medium text-muted-foreground">No chunks matched</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Try lowering the threshold or switching to hybrid mode
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {result.results.map((chunk, i) => (
                      <ChunkCard key={chunk.id} chunk={chunk} index={i} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
