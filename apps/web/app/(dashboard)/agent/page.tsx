"use client";

import { useState } from "react";
import { Brain, Settings, History, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Header } from "@/components/layout";
import {
  AgentChatPanel,
  AgentConversationList,
  AgentMemoryPanel,
  AgentProfileSettings,
} from "@/components/agent";

type RightPanel = "memory" | "settings" | null;

export default function AgentPage(): React.JSX.Element {
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [showHistoryDialog, setShowHistoryDialog] = useState(false);
  const [rightPanel, setRightPanel] = useState<RightPanel>(null);
  const [historyRefresh, setHistoryRefresh] = useState(0);

  function handleConversationCreated(id: string): void {
    setActiveConversationId(id);
    setHistoryRefresh((n) => n + 1);
  }

  function handleNewConversation(): void {
    setActiveConversationId(null);
  }

  function handleSelectConversation(id: string): void {
    setActiveConversationId(id);
    setShowHistoryDialog(false);
  }

  function togglePanel(panel: RightPanel): void {
    setRightPanel((prev) => (prev === panel ? null : panel));
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header
        title="AI Agent"
        description="Your personal assistant with memory and tools"
      >
        <div className="flex items-center gap-1">
          {/* History dialog — mobile only */}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 lg:hidden"
            onClick={() => setShowHistoryDialog(true)}
          >
            <History className="h-4 w-4" />
            <span className="sr-only">Conversation history</span>
          </Button>

          <Separator orientation="vertical" className="mx-0.5 h-5" />

          {/* Memory panel toggle */}
          <Button
            variant={rightPanel === "memory" ? "secondary" : "ghost"}
            size="icon"
            className="h-8 w-8"
            onClick={() => togglePanel("memory")}
          >
            <Brain className="h-4 w-4" />
            <span className="sr-only">Memory</span>
          </Button>

          {/* Settings panel toggle */}
          <Button
            variant={rightPanel === "settings" ? "secondary" : "ghost"}
            size="icon"
            className="h-8 w-8"
            onClick={() => togglePanel("settings")}
          >
            <Settings className="h-4 w-4" />
            <span className="sr-only">Agent settings</span>
          </Button>
        </div>
      </Header>

      <div className="flex flex-1 overflow-hidden">
        {/* Left sidebar — conversation history (desktop) */}
        <div className="hidden w-56 shrink-0 border-r lg:flex lg:flex-col">
          <AgentConversationList
            activeConversationId={activeConversationId}
            onSelect={handleSelectConversation}
            onNew={handleNewConversation}
            refreshTrigger={historyRefresh}
          />
        </div>

        {/* Main chat area */}
        <div className="flex flex-1 flex-col overflow-hidden">
          <AgentChatPanel
            conversationId={activeConversationId}
            onConversationCreated={handleConversationCreated}
          />
        </div>

        {/* Right panel — Memory or Settings */}
        {rightPanel && (
          <div className="hidden w-80 shrink-0 border-l md:flex md:flex-col">
            <div className="flex items-center justify-between border-b px-3 py-2">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {rightPanel === "memory" ? "Memory" : "Profile Settings"}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={() => setRightPanel(null)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="flex-1 overflow-hidden">
              {rightPanel === "memory" ? <AgentMemoryPanel /> : <AgentProfileSettings />}
            </div>
          </div>
        )}
      </div>

      {/* Mobile: conversation history dialog */}
      <Dialog open={showHistoryDialog} onOpenChange={setShowHistoryDialog}>
        <DialogContent className="max-w-sm p-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Conversations</DialogTitle>
          </DialogHeader>
          <div className="h-[60vh]">
            <AgentConversationList
              activeConversationId={activeConversationId}
              onSelect={handleSelectConversation}
              onNew={handleNewConversation}
              refreshTrigger={historyRefresh}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
