"use client";

import { useState, useEffect } from "react";
import { FileText, Image as ImageIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ImageViewer } from "./image-viewer";
import { createClient } from "@/lib/supabase/client";

export interface Citation {
  index: number;
  document_id: string;
  filename: string;
  chunk_id: string;
  content_preview: string;
  page_number?: number;
  type: "text" | "image";
  file_path?: string;
  similarity: number;
}

interface CitationCardProps {
  citation: Citation;
  highlighted: boolean;
  onHighlight: (index: number) => void;
}

export function CitationCard({ citation, highlighted, onHighlight }: CitationCardProps): React.JSX.Element {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);

  useEffect(() => {
    if (citation.type === "image" && citation.file_path) {
      const supabase = createClient();
      supabase.storage
        .from("documents")
        .createSignedUrl(citation.file_path, 3600)
        .then(({ data }) => {
          if (data?.signedUrl) setImageUrl(data.signedUrl);
        })
        .catch(() => {});
    }
  }, [citation.type, citation.file_path]);

  const similarityPct = Math.round(citation.similarity * 100);

  return (
    <>
      <div
        className={cn(
          "group rounded-lg border p-3 cursor-pointer transition-colors hover:bg-muted/50",
          highlighted && "border-primary bg-primary/5"
        )}
        onClick={() => onHighlight(citation.index)}
      >
        <div className="flex items-start gap-2">
          {/* Index badge */}
          <Badge
            variant={highlighted ? "default" : "outline"}
            className="shrink-0 h-5 w-5 rounded-full p-0 flex items-center justify-center text-[10px]"
          >
            {citation.index}
          </Badge>

          <div className="flex-1 min-w-0">
            {/* Header row */}
            <div className="flex items-center gap-1.5 mb-1">
              {citation.type === "image" ? (
                <ImageIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              ) : (
                <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              )}
              <span className="text-xs font-medium truncate">{citation.filename}</span>
              {citation.page_number && (
                <Badge variant="secondary" className="text-[10px] py-0 px-1.5 h-4 shrink-0">
                  p.{citation.page_number}
                </Badge>
              )}
              <Badge variant="secondary" className="text-[10px] py-0 px-1.5 h-4 shrink-0 ml-auto">
                {similarityPct}% match
              </Badge>
            </div>

            {/* Content */}
            {citation.type === "image" ? (
              imageUrl ? (
                <div
                  className="mt-2 cursor-zoom-in"
                  onClick={(e) => { e.stopPropagation(); setViewerOpen(true); }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt={citation.filename}
                    className="w-full h-24 object-cover rounded border"
                  />
                </div>
              ) : (
                <div className="mt-1 h-16 rounded border bg-muted flex items-center justify-center">
                  <ImageIcon className="h-6 w-6 text-muted-foreground" />
                </div>
              )
            ) : (
              <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed">
                {citation.content_preview}
              </p>
            )}
          </div>
        </div>
      </div>

      {citation.type === "image" && imageUrl && (
        <ImageViewer
          src={imageUrl}
          alt={citation.filename}
          open={viewerOpen}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </>
  );
}
