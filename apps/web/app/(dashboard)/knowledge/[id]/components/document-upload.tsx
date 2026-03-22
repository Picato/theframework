"use client";

import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { Upload, X, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";

// ── Constants ─────────────────────────────────────────────────────────────────

const ACCEPTED_TYPES = {
  "application/pdf": [".pdf"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "text/plain": [".txt"],
  "text/html": [".html"],
  "text/markdown": [".md"],
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/webp": [".webp"],
};

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

// ── Types ─────────────────────────────────────────────────────────────────────

interface PendingFile {
  file: File;
  preview?: string; // object URL for images
}

interface DocumentUploadProps {
  knowledgeId: string;
  onUploadComplete?: () => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function DocumentUpload({ knowledgeId, onUploadComplete }: DocumentUploadProps): React.JSX.Element {
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [uploading, setUploading] = useState(false);

  const onDrop = useCallback((accepted: File[]) => {
    const newFiles: PendingFile[] = accepted.map((file) => ({
      file,
      preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
    }));
    setPendingFiles((prev) => [...prev, ...newFiles]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_TYPES,
    maxSize: MAX_FILE_SIZE,
    onDropRejected: (rejections) => {
      for (const r of rejections) {
        toast.error(`${r.file.name}: ${r.errors.map((e) => e.message).join(", ")}`);
      }
    },
  });

  function removeFile(index: number): void {
    setPendingFiles((prev) => {
      const copy = [...prev];
      const removed = copy.splice(index, 1)[0];
      if (removed.preview) URL.revokeObjectURL(removed.preview);
      return copy;
    });
  }

  async function handleUpload(): Promise<void> {
    if (pendingFiles.length === 0) return;
    setUploading(true);

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    let successCount = 0;

    for (const { file, preview } of pendingFiles) {
      try {
        // 1. Upload to Supabase Storage
        const filePath = `${knowledgeId}/${crypto.randomUUID()}-${file.name}`;
        const { error: storageError } = await supabase.storage
          .from("documents")
          .upload(filePath, file, { contentType: file.type, upsert: false });

        if (storageError) throw new Error(storageError.message);

        // 2. Insert document record
        const { data: doc, error: docError } = await supabase
          .from("documents")
          .insert({
            filename: file.name,
            content_type: file.type,
            file_path: filePath,
            status: "pending",
            uploaded_by: user?.id,
          })
          .select("id")
          .single<{ id: string }>();

        if (docError || !doc) throw new Error(docError?.message ?? "Insert failed");

        // 3. Link to knowledge base
        const { error: linkError } = await supabase
          .from("document_knowledges")
          .insert({ document_id: doc.id, knowledge_id: knowledgeId });

        if (linkError) throw new Error(linkError.message);

        // 4. Trigger backend processing (best-effort; polling is the fallback)
        fetch("/api/process/trigger", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ document_id: doc.id }),
        }).catch(() => {
          // Non-critical — polling job will pick it up
        });

        if (preview) URL.revokeObjectURL(preview);
        successCount++;
      } catch (err) {
        toast.error(`Failed to upload ${file.name}: ${err instanceof Error ? err.message : "Unknown error"}`);
      }
    }

    setPendingFiles([]);
    setUploading(false);

    if (successCount > 0) {
      toast.success(`${successCount} file(s) uploaded — processing started`);
      onUploadComplete?.();
    }
  }

  return (
    <div className="space-y-4">
      {/* Drop zone */}
      <div
        {...getRootProps()}
        className={`
          flex cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-8
          transition-colors
          ${isDragActive ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:border-primary/50"}
        `}
      >
        <input {...getInputProps()} />
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted">
          <Upload className="h-6 w-6 text-muted-foreground" />
        </div>
        <div className="text-center">
          <p className="text-sm font-medium">
            {isDragActive ? "Drop files here" : "Drag & drop files, or click to select"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            PDF, DOCX, TXT, HTML, MD, PNG, JPG, WEBP — up to 50 MB each
          </p>
        </div>
      </div>

      {/* Pending file list */}
      {pendingFiles.length > 0 && (
        <div className="space-y-2">
          {pendingFiles.map(({ file, preview }, i) => (
            <div
              key={`${file.name}-${i}`}
              className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2"
            >
              {/* Preview / icon */}
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview}
                  alt={file.name}
                  className="h-10 w-10 rounded object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded bg-muted">
                  <FileText className="h-5 w-5 text-muted-foreground" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{file.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatBytes(file.size)} · {file.type || "unknown"}
                </p>
              </div>

              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-muted-foreground"
                onClick={() => removeFile(i)}
                disabled={uploading}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}

          <Button
            className="w-full"
            onClick={() => void handleUpload()}
            disabled={uploading}
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Uploading…
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Upload {pendingFiles.length} file{pendingFiles.length > 1 ? "s" : ""}
              </>
            )}
          </Button>
        </div>
      )}

    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
