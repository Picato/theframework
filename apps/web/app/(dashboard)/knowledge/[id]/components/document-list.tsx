"use client";

import { useState } from "react";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  FileText, Image as ImageIcon, FileCode, File, Loader2, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { DocumentRow } from "./knowledge-documents";

// ── Props ─────────────────────────────────────────────────────────────────────

interface DocumentListProps {
  documents: DocumentRow[];
  loading: boolean;
  /** Called after a successful delete so the parent can re-fetch */
  onRefresh: () => void;
}

// ── Status badge ──────────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  ready:      { label: "Ready",      variant: "default"     as const },
  processing: { label: "Processing", variant: "secondary"   as const },
  pending:    { label: "Pending",    variant: "outline"     as const },
  error:      { label: "Error",      variant: "destructive" as const },
};

function StatusBadge({ status }: { status: DocumentRow["status"] }): React.JSX.Element {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.pending;
  const isInProgress = status === "pending" || status === "processing";
  return (
    <Badge variant={cfg.variant} className="gap-1 whitespace-nowrap">
      {isInProgress && <Loader2 className="h-3 w-3 animate-spin" />}
      {cfg.label}
    </Badge>
  );
}

// ── File icon ─────────────────────────────────────────────────────────────────

function FileIcon({ contentType }: { contentType: string }): React.JSX.Element {
  if (contentType.startsWith("image/"))
    return <ImageIcon className="h-5 w-5 text-blue-500" />;
  if (contentType === "application/pdf")
    return <FileText className="h-5 w-5 text-red-500" />;
  if (contentType.includes("wordprocessingml") || contentType === "application/msword")
    return <FileText className="h-5 w-5 text-blue-600" />;
  if (contentType === "text/html" || contentType === "text/markdown" || contentType === "text/x-markdown")
    return <FileCode className="h-5 w-5 text-orange-500" />;
  return <File className="h-5 w-5 text-muted-foreground" />;
}

function ContentTypeBadge({ contentType }: { contentType: string }): React.JSX.Element {
  const raw = contentType.split("/").pop() ?? contentType;
  // Shorten verbose MIME types for display
  const label = raw
    .replace("vnd.openxmlformats-officedocument.wordprocessingml.document", "docx")
    .replace("x-markdown", "md")
    .toUpperCase()
    .slice(0, 8);
  return (
    <Badge variant="outline" className="font-mono text-xs">
      {label}
    </Badge>
  );
}

// ── Skeleton rows while loading ───────────────────────────────────────────────

function LoadingRows(): React.JSX.Element {
  return (
    <>
      {[1, 2, 3].map((i) => (
        <TableRow key={i}>
          <TableCell><Skeleton className="h-5 w-5 rounded" /></TableCell>
          <TableCell><Skeleton className="h-4 w-48" /></TableCell>
          <TableCell><Skeleton className="h-5 w-12" /></TableCell>
          <TableCell><Skeleton className="h-5 w-20" /></TableCell>
          <TableCell><Skeleton className="h-4 w-8" /></TableCell>
          <TableCell><Skeleton className="h-4 w-20" /></TableCell>
          <TableCell />
        </TableRow>
      ))}
    </>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function DocumentList({ documents, loading, onRefresh }: DocumentListProps): React.JSX.Element {
  const [deleting, setDeleting] = useState<Set<string>>(new Set());

  async function handleDelete(docId: string, filename: string): Promise<void> {
    if (!confirm(`Delete "${filename}"?\n\nThis will permanently remove the file and all its processed chunks.`)) return;

    setDeleting((prev) => new Set([...prev, docId]));

    try {
      const res = await fetch(`/api/documents/${docId}`, { method: "DELETE" });

      if (!res.ok) {
        const body = await res.json() as { error?: string; detail?: string };
        throw new Error(body.detail ?? body.error ?? `HTTP ${res.status}`);
      }

      toast.success(`"${filename}" deleted`);
      onRefresh();
    } catch (err) {
      toast.error(`Delete failed: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setDeleting((prev) => {
        const next = new Set(prev);
        next.delete(docId);
        return next;
      });
    }
  }

  // Empty state
  if (!loading && documents.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-14 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
          <FileText className="h-6 w-6 text-muted-foreground/60" />
        </div>
        <p className="text-sm text-muted-foreground">
          No documents yet. Upload your first file above.
        </p>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-8 pl-4" />
          <TableHead>Filename</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Chunks</TableHead>
          <TableHead>Uploaded</TableHead>
          <TableHead className="w-10" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading ? (
          <LoadingRows />
        ) : (
          documents.map((doc) => (
            <TableRow key={doc.id}>
              {/* File type icon */}
              <TableCell className="pl-4">
                <FileIcon contentType={doc.content_type} />
              </TableCell>

              {/* Filename + error message */}
              <TableCell className="max-w-xs font-medium">
                <span className="block truncate" title={doc.filename}>
                  {doc.filename}
                </span>
                {doc.status === "error" && doc.metadata.error && (
                  <span
                    className="block truncate text-xs text-destructive"
                    title={doc.metadata.error}
                  >
                    {doc.metadata.error}
                  </span>
                )}
              </TableCell>

              {/* MIME badge */}
              <TableCell>
                <ContentTypeBadge contentType={doc.content_type} />
              </TableCell>

              {/* Status badge with spinner */}
              <TableCell>
                <StatusBadge status={doc.status} />
              </TableCell>

              {/* Chunk count */}
              <TableCell className="text-right tabular-nums text-sm text-muted-foreground">
                {doc.metadata.chunks_count != null ? doc.metadata.chunks_count : "—"}
              </TableCell>

              {/* Upload date */}
              <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                {new Date(doc.created_at).toLocaleDateString()}
              </TableCell>

              {/* Delete */}
              <TableCell>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                  onClick={() => void handleDelete(doc.id, doc.filename)}
                  disabled={deleting.has(doc.id)}
                  title="Delete document"
                >
                  {deleting.has(doc.id) ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </Button>
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}
