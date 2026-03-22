"use client";

import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { Citation } from "./citation-card";

export interface ChatMessageData {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  isStreaming?: boolean;
}

interface ChatMessageProps {
  message: ChatMessageData;
  onCitationClick?: (index: number) => void;
}

// Render text with inline [N] citation badges
function ContentWithCitations({
  content,
  citations,
  onCitationClick,
}: {
  content: string;
  citations: Citation[];
  onCitationClick?: (index: number) => void;
}): React.JSX.Element {
  if (!citations.length || !onCitationClick) {
    return (
      <div className="prose prose-sm dark:prose-invert max-w-none">
        <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
          {content}
        </ReactMarkdown>
      </div>
    );
  }

  // Split on [N] markers
  const parts = content.split(/(\[\d+\])/g);

  return (
    <div className="prose prose-sm dark:prose-invert max-w-none">
      {parts.map((part, i) => {
        const match = /^\[(\d+)\]$/.exec(part);
        if (match) {
          const idx = parseInt(match[1], 10);
          if (citations.some((c) => c.index === idx)) {
            return (
              <Badge
                key={i}
                variant="secondary"
                className="cursor-pointer inline-flex h-4 min-w-4 px-1 text-[10px] font-mono align-middle mx-0.5 hover:bg-primary hover:text-primary-foreground transition-colors"
                onClick={() => onCitationClick(idx)}
              >
                {idx}
              </Badge>
            );
          }
        }
        return part ? (
          <ReactMarkdown
            key={i}
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight]}
          >
            {part}
          </ReactMarkdown>
        ) : null;
      })}
    </div>
  );
}

export const ChatMessage = memo(function ChatMessage({
  message,
  onCitationClick,
}: ChatMessageProps): React.JSX.Element {
  const isUser = message.role === "user";
  const { isStreaming, content, citations = [] } = message;

  return (
    <div className={cn("flex gap-3 px-4 py-3", isUser ? "flex-row-reverse" : "flex-row")}>
      {/* Avatar */}
      <div
        className={cn(
          "mt-1 h-7 w-7 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold",
          isUser
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-muted-foreground border"
        )}
      >
        {isUser ? "U" : "AI"}
      </div>

      {/* Bubble */}
      <div
        className={cn(
          "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm",
          isUser
            ? "bg-primary text-primary-foreground rounded-tr-sm"
            : "bg-muted rounded-tl-sm"
        )}
      >
        {isStreaming && !content ? (
          <div className="flex flex-col gap-2 py-1">
            <Skeleton className="h-3 w-48" />
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-3 w-52" />
          </div>
        ) : isUser ? (
          <p className="whitespace-pre-wrap">{content}</p>
        ) : (
          <ContentWithCitations
            content={content}
            citations={citations}
            onCitationClick={onCitationClick}
          />
        )}

        {/* Streaming cursor */}
        {isStreaming && content && (
          <span className="inline-block w-1.5 h-4 bg-current animate-pulse ml-0.5 align-text-bottom" />
        )}
      </div>
    </div>
  );
});
