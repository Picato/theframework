import { Header } from "@/components/layout";
import { Bot } from "lucide-react";

export default function AgentPage(): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header title="AI Agent" description="Autonomous tasks with human-in-the-loop approval" />

      <div className="flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
            <Bot className="h-8 w-8 text-muted-foreground" />
          </div>
          <div>
            <p className="font-medium">Agent interface coming soon</p>
            <p className="text-sm text-muted-foreground">
              Tool-using AI agent with human approval workflow.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
