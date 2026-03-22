"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DocumentUpload } from "./document-upload";
import { DocumentList } from "./document-list";

export interface DocumentRow {
  id: string;
  filename: string;
  content_type: string;
  status: "pending" | "processing" | "ready" | "error";
  metadata: { chunks_count?: number; error?: string };
  created_at: string;
}

interface KnowledgeDocumentsProps {
  knowledgeId: string;
}

const POLL_INTERVAL_MS = 3_000;

export function KnowledgeDocuments({ knowledgeId }: KnowledgeDocumentsProps): React.JSX.Element {
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Fetch ─────────────────────────────────────────────────────────────────

  const fetchDocuments = useCallback(async () => {
    const supabase = createClient();

    const { data: links } = await supabase
      .from("document_knowledges")
      .select("document_id")
      .eq("knowledge_id", knowledgeId);

    if (!links || links.length === 0) {
      setDocuments([]);
      setLoading(false);
      return;
    }

    const ids = links.map((l: { document_id: string }) => l.document_id);

    const { data: docs } = await supabase
      .from("documents")
      .select("id, filename, content_type, status, metadata, created_at")
      .in("id", ids)
      .order("created_at", { ascending: false });

    setDocuments((docs as DocumentRow[]) ?? []);
    setLoading(false);
  }, [knowledgeId]);

  // ── Initial load ──────────────────────────────────────────────────────────

  useEffect(() => {
    void fetchDocuments();
  }, [fetchDocuments]);

  // ── Polling — active while any document is in-progress ───────────────────

  const hasInProgress = documents.some(
    (d) => d.status === "pending" || d.status === "processing"
  );

  useEffect(() => {
    if (hasInProgress) {
      // Start polling if not already running
      if (!pollRef.current) {
        pollRef.current = setInterval(() => void fetchDocuments(), POLL_INTERVAL_MS);
      }
    } else {
      // Stop polling when nothing is in-progress
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    }

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [hasInProgress, fetchDocuments]);

  // ── Derived stats ─────────────────────────────────────────────────────────

  const readyCount = documents.filter((d) => d.status === "ready").length;
  const pendingCount = documents.filter(
    (d) => d.status === "pending" || d.status === "processing"
  ).length;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Stats bar */}
      {!loading && (
        <div className="flex items-center gap-2">
          <Badge variant="secondary">
            {documents.length} document{documents.length !== 1 ? "s" : ""}
          </Badge>
          {readyCount > 0 && (
            <Badge variant="default">{readyCount} ready</Badge>
          )}
          {pendingCount > 0 && (
            <Badge variant="outline" className="gap-1 text-amber-600 border-amber-400">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
              </span>
              {pendingCount} processing
            </Badge>
          )}
        </div>
      )}

      {/* Upload card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Upload Documents</CardTitle>
          <CardDescription>
            PDF, DOCX, TXT, HTML, Markdown, PNG, JPG, WEBP — up to 50 MB each.
            Files are automatically chunked and embedded after upload.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* onUploadComplete triggers immediate re-fetch AND starts polling */}
          <DocumentUpload
            knowledgeId={knowledgeId}
            onUploadComplete={() => void fetchDocuments()}
          />
        </CardContent>
      </Card>

      {/* Document list card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Documents</CardTitle>
          <CardDescription>
            {hasInProgress
              ? "Processing in progress — status refreshes automatically every 3 seconds."
              : "Ready documents are available for RAG chat."}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <DocumentList
            documents={documents}
            loading={loading}
            onRefresh={() => void fetchDocuments()}
          />
        </CardContent>
      </Card>
    </div>
  );
}
