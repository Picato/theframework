import { streamText, type CoreMessage } from "ai";
import { getLLM } from "../lib/llm.js";
import { getLangfuse } from "../lib/langfuse.js";
import { supabase } from "../lib/supabase.js";
import { getSession } from "./session-manager.js";
import { assembleSystemPrompt } from "./prompt-assembler.js";
import { buildToolMap } from "../tools/registry.js";
import type { AgentConversation, AgentMessage, SSEEvent } from "../types/message.types.js";

const MAX_TOOL_ITERATIONS = 10;
const HISTORY_LIMIT = 20;

export interface RunAgentInput {
  userId: string;
  message: string;
  conversationId?: string;
  channel: "web" | "telegram";
  channelChatId: string;
}

export interface RunAgentOutput {
  conversationId: string;
  // Async iterator of SSE events for streaming (web) or full text (Telegram)
  stream: AsyncIterable<SSEEvent>;
}

/**
 * Core agent execution engine.
 * Loads session → assembles prompt → runs LLM with tools → streams response → persists.
 */
export async function runAgent(input: RunAgentInput): Promise<RunAgentOutput> {
  const { userId, message, channel, channelChatId } = input;
  const startTime = Date.now();

  // ── 1. Load agent session ───────────────────────────────────────────────────
  const session = await getSession(userId);
  const agentId = session.agent.id;

  // ── 2. Resolve/create conversation ─────────────────────────────────────────
  const conversation = await resolveConversation({
    conversationId: input.conversationId,
    agentId,
    userId,
    channel,
    channelChatId,
    firstMessage: message,
  });

  // ── 3. Save user message ────────────────────────────────────────────────────
  await saveMessage({
    conversationId: conversation.id,
    senderType: "user",
    senderId: userId,
    contentType: "text",
    textContent: message,
  });

  // ── 4. Load conversation history ────────────────────────────────────────────
  const history = await loadHistory(conversation.id);

  // ── 5. Assemble system prompt ───────────────────────────────────────────────
  const systemPrompt = await assembleSystemPrompt(session, userId, message);

  // ── 6. Build tool map ───────────────────────────────────────────────────────
  const tools = buildToolMap(agentId, session.toolNames);

  // ── 7. Langfuse trace ───────────────────────────────────────────────────────
  const langfuse = getLangfuse();
  const trace = langfuse.trace({
    name: "agent-chat",
    userId,
    sessionId: conversation.id,
    input: message,
    metadata: { channel, agentId, toolCount: Object.keys(tools).length },
  });

  // ── 8. Stream LLM response with tool loop ──────────────────────────────────
  const messages: CoreMessage[] = [
    ...history,
    { role: "user", content: message },
  ];

  const { stream, conversationId } = createAgentStream({
    systemPrompt,
    messages,
    tools,
    conversationId: conversation.id,
    agentId,
    userId,
    trace,
    startTime,
  });

  return { conversationId, stream };
}

interface StreamInput {
  systemPrompt: string;
  messages: CoreMessage[];
  tools: ReturnType<typeof buildToolMap>;
  conversationId: string;
  agentId: string;
  userId: string;
  trace: ReturnType<ReturnType<typeof getLangfuse>["trace"]>;
  startTime: number;
}

function createAgentStream(input: StreamInput): { stream: AsyncIterable<SSEEvent>; conversationId: string } {
  const { systemPrompt, messages, tools, conversationId, agentId, userId, trace, startTime } = input;

  async function* generateStream(): AsyncGenerator<SSEEvent> {
    let fullText = "";
    const toolCallsLog: Array<{ name: string; args: unknown; result: unknown }> = [];
    // Pending tool-call args keyed by toolCallId — matched with result when it arrives
    const pendingToolCalls = new Map<string, { name: string; args: unknown }>();

    try {
      const result = streamText({
        model: getLLM(),
        system: systemPrompt,
        messages,
        tools,
        maxSteps: MAX_TOOL_ITERATIONS,
      });

      // Iterate fullStream — cast to unknown first to avoid SDK union narrowing issues
      for await (const rawPart of result.fullStream) {
        const part = rawPart as {
          type: string;
          textDelta?: string;
          toolCallId?: string;
          toolName?: string;
          args?: unknown;
          result?: unknown;
        };

        if (part.type === "text-delta" && part.textDelta) {
          fullText += part.textDelta;
          yield { type: "text_delta", data: { delta: part.textDelta } };
        } else if (part.type === "tool-call" && part.toolCallId) {
          pendingToolCalls.set(part.toolCallId, {
            name: part.toolName ?? "unknown",
            args: part.args ?? {},
          });
          yield {
            type: "tool_call",
            data: { tool_name: part.toolName ?? "unknown", args: part.args ?? {} },
          };
        } else if (part.type === "tool-result" && part.toolCallId) {
          const pending = pendingToolCalls.get(part.toolCallId);
          const toolName = pending?.name ?? part.toolName ?? "unknown";
          const toolArgs = pending?.args ?? {};

          toolCallsLog.push({ name: toolName, args: toolArgs, result: part.result });

          await saveMessage({
            conversationId,
            senderType: "tool",
            senderId: toolName,
            contentType: "tool_call",
            textContent: null,
            structuredData: { tool_name: toolName, args: toolArgs, result: part.result },
          });

          yield {
            type: "tool_result",
            data: { tool_name: toolName, result: part.result },
          };

          pendingToolCalls.delete(part.toolCallId);
        }
      }

      // ── Persist final agent message ─────────────────────────────────────
      await saveMessage({
        conversationId,
        senderType: "agent",
        senderId: agentId,
        contentType: "text",
        textContent: fullText,
      });

      // ── Langfuse generation span ────────────────────────────────────────
      trace.generation({
        name: "agent-response",
        model: process.env.LLM_MODEL ?? "claude-sonnet-4-5",
        input: messages,
        output: fullText,
        metadata: {
          latency_ms: Date.now() - startTime,
          tool_calls: toolCallsLog.length,
          channel: "web",
          agentId,
          userId,
        },
      });
      getLangfuse().flushAsync();

      yield { type: "done", data: { conversation_id: conversationId } };
    } catch (err) {
      const message_ = err instanceof Error ? err.message : "Unknown error";
      yield { type: "error", data: { message: message_ } };
    }
  }

  return { stream: generateStream(), conversationId };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

interface ResolveConversationInput {
  conversationId?: string;
  agentId: string;
  userId: string;
  channel: "web" | "telegram";
  channelChatId: string;
  firstMessage: string;
}

async function resolveConversation(input: ResolveConversationInput): Promise<AgentConversation> {
  const { conversationId, agentId, userId, channel, channelChatId, firstMessage } = input;

  if (conversationId) {
    const { data } = await supabase
      .from("agent_conversations")
      .select("*")
      .eq("id", conversationId)
      .eq("user_id", userId)
      .single();

    if (data) return data as AgentConversation;
  }

  // Create new conversation
  const title = firstMessage.length > 60
    ? firstMessage.slice(0, 57) + "..."
    : firstMessage;

  const { data, error } = await supabase
    .from("agent_conversations")
    .insert({
      agent_id: agentId,
      user_id: userId,
      channel,
      channel_chat_id: channelChatId,
      title,
      status: "active",
    })
    .select()
    .single();

  if (error) throw new Error(`Failed to create conversation: ${error.message}`);
  return data as AgentConversation;
}

async function loadHistory(conversationId: string): Promise<CoreMessage[]> {
  const { data } = await supabase
    .from("agent_messages")
    .select("sender_type, content_type, text_content, structured_data")
    .eq("conversation_id", conversationId)
    .in("content_type", ["text"])
    .order("created_at", { ascending: true })
    .limit(HISTORY_LIMIT);

  return (data ?? [])
    .filter((m) => m.text_content && m.sender_type !== "tool")
    .map((m): CoreMessage => ({
      role: m.sender_type === "user" ? "user" : "assistant",
      content: m.text_content as string,
    }));
}

interface SaveMessageInput {
  conversationId: string;
  senderType: "user" | "agent" | "tool";
  senderId: string | null;
  contentType: "text" | "tool_call" | "tool_result";
  textContent: string | null;
  structuredData?: Record<string, unknown>;
}

async function saveMessage(input: SaveMessageInput): Promise<void> {
  const { conversationId, senderType, senderId, contentType, textContent, structuredData } = input;

  await supabase.from("agent_messages").insert({
    conversation_id: conversationId,
    sender_type: senderType,
    sender_id: senderId,
    content_type: contentType,
    text_content: textContent,
    structured_data: structuredData ?? {},
  });
}
