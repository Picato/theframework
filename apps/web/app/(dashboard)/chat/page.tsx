import { ChatLayout } from "@/components/chat";

export default function ChatPage(): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col overflow-hidden h-full">
      <ChatLayout />
    </div>
  );
}
