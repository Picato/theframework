import { Header } from "@/components/layout";
import { MessageSquare } from "lucide-react";

export default function ChatPage(): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header title="Chat" description="Chat with your knowledge bases" />

      <div className="flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
            <MessageSquare className="h-8 w-8 text-muted-foreground" />
          </div>
          <div>
            <p className="font-medium">Chat interface coming soon</p>
            <p className="text-sm text-muted-foreground">
              RAG-powered chat with document citations.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
