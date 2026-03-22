"use client";

import { FileSearch } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CitationCard, type Citation } from "./citation-card";

interface CitationsPanelProps {
  citations: Citation[];
  highlightedIndex: number | null;
  onHighlight: (index: number) => void;
}

export function CitationsPanel({ citations, highlightedIndex, onHighlight }: CitationsPanelProps): React.JSX.Element {
  return (
    <div className="flex flex-col h-full border-l">
      <div className="px-4 py-3 border-b">
        <h3 className="text-sm font-semibold">Sources</h3>
        {citations.length > 0 && (
          <p className="text-xs text-muted-foreground mt-0.5">
            {citations.length} citation{citations.length !== 1 ? "s" : ""} from your knowledge bases
          </p>
        )}
      </div>

      <ScrollArea className="flex-1">
        <div className="p-3 flex flex-col gap-2">
          {citations.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                <FileSearch className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Ask a question to see source citations here
              </p>
            </div>
          ) : (
            citations.map((c) => (
              <CitationCard
                key={c.chunk_id}
                citation={c}
                highlighted={highlightedIndex === c.index}
                onHighlight={onHighlight}
              />
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
