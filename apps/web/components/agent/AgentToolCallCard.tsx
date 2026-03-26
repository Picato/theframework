"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Search, Globe, Brain, Pen } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ToolCallData } from "@/lib/agent/use-agent-chat";

const TOOL_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  search_knowledge: Search,
  web_search: Globe,
  memory_read: Brain,
  memory_write: Pen,
};

const TOOL_LABELS: Record<string, string> = {
  search_knowledge: "Searching knowledge base",
  web_search: "Searching the web",
  memory_read: "Reading memory",
  memory_write: "Saving to memory",
};

interface AgentToolCallCardProps {
  toolCall: ToolCallData;
}

export function AgentToolCallCard({ toolCall }: AgentToolCallCardProps): React.JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const Icon = TOOL_ICONS[toolCall.tool_name] ?? Search;
  const label = TOOL_LABELS[toolCall.tool_name] ?? toolCall.tool_name;
  const hasResult = toolCall.result !== undefined;

  return (
    <div className="my-1 rounded-lg border border-border/60 bg-muted/30 text-sm">
      <button
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/50 rounded-lg transition-colors"
      >
        <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        <span className="text-muted-foreground flex-1 font-medium">{label}</span>
        <div className="flex items-center gap-1.5">
          {hasResult ? (
            <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
          ) : (
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
          )}
          {expanded ? (
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3 w-3 text-muted-foreground" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-border/60 px-3 py-2 space-y-2">
          {toolCall.args !== undefined && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                Input
              </p>
              <pre className={cn(
                "text-xs bg-muted rounded p-2 overflow-x-auto whitespace-pre-wrap break-words",
                "max-h-32 overflow-y-auto"
              )}>
                {JSON.stringify(toolCall.args, null, 2)}
              </pre>
            </div>
          )}
          {hasResult && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">
                Result
              </p>
              <pre className={cn(
                "text-xs bg-muted rounded p-2 overflow-x-auto whitespace-pre-wrap break-words",
                "max-h-48 overflow-y-auto"
              )}>
                {typeof toolCall.result === "string"
                  ? toolCall.result
                  : JSON.stringify(toolCall.result, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
