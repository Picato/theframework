import { streamText, createUIMessageStream, createUIMessageStreamResponse, generateId } from "ai";
import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { createEmbeddingProvider } from "@/lib/ai/embedding";
import { getLLM } from "@/lib/ai";
import { getLangfuse } from "@/lib/langfuse";

interface IncomingBody {
  messages?: Array<{ role: "user" | "assistant"; content: string }>;
  knowledgeIds?: string[];
  chatSessionId?: string | null;
}

interface ChunkRow {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  document_id: string;
  filename: string;
  similarity: number;
}

interface StoredMessage {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
}

interface Citation {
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

export async function POST(request: NextRequest): Promise<Response> {
  const startTime = Date.now();

  // ── Auth ───────────────────────────────────────────────────────────────────
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  // ── Parse body ─────────────────────────────────────────────────────────────
  const body = (await request.json()) as IncomingBody;
  const { messages = [], knowledgeIds = [], chatSessionId } = body;

  const userMessages = messages.filter((m) => m.role === "user");
  const currentUserMessage = userMessages[userMessages.length - 1]?.content ?? "";

  if (!currentUserMessage.trim()) {
    return new Response(JSON.stringify({ error: "Empty message" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (knowledgeIds.length === 0) {
    return new Response(JSON.stringify({ error: "No knowledge bases selected" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // ── Step 1: Read settings ──────────────────────────────────────────────────
  const [embeddingSettings, promptSettings, retrievalSettings] = await Promise.all([
    getSettings("embedding"),
    getSettings("prompt_template"),
    getSettings("retrieval"),
  ]);

  // ── Step 2: Embed user question ────────────────────────────────────────────
  const embeddingProvider = createEmbeddingProvider(embeddingSettings);
  const queryVector = await embeddingProvider.embedText(currentUserMessage);

  // ── Step 3: Vector search ──────────────────────────────────────────────────
  const { data: chunks, error: searchError } = await supabase.rpc("match_chunks", {
    query_embedding: queryVector,
    knowledge_ids: knowledgeIds,
    match_threshold: retrievalSettings.match_threshold,
    match_count: retrievalSettings.match_count,
  });

  if (searchError) {
    console.error("Vector search error:", searchError);
  }

  const retrievedChunks: ChunkRow[] = (chunks as ChunkRow[]) ?? [];

  // ── Step 4: Build context + citations ──────────────────────────────────────
  const citations: Citation[] = retrievedChunks.map((chunk, i) => {
    const meta = chunk.metadata as {
      type?: string;
      page_number?: number;
      file_path?: string;
    };
    const isImage = meta?.type === "image";
    return {
      index: i + 1,
      document_id: chunk.document_id,
      filename: chunk.filename,
      chunk_id: chunk.id,
      content_preview: isImage
        ? `[Image: ${chunk.filename}]`
        : chunk.content.slice(0, 150),
      page_number: meta?.page_number,
      type: isImage ? "image" : "text",
      file_path: meta?.file_path,
      similarity: chunk.similarity,
    };
  });

  const contextLines =
    retrievedChunks.length > 0
      ? retrievedChunks
          .map((chunk, i) => {
            const meta = chunk.metadata as { type?: string; page_number?: number };
            const isImage = meta?.type === "image";
            if (isImage) {
              return `[${i + 1}] Image: ${chunk.filename} (visual content from uploaded image)`;
            }
            const page = meta?.page_number ? `, Page ${meta.page_number}` : "";
            return `[${i + 1}] Source: ${chunk.filename}${page}: ${chunk.content}`;
          })
          .join("\n\n")
      : "No relevant context found in the knowledge base.";

  const contextBlock =
    `--- CONTEXT ---\n${contextLines}\n--- END CONTEXT ---\n\n` +
    `Answer based on the context above. Cite sources using [1], [2], etc.\n\n`;

  // ── Step 5: Load chat history ──────────────────────────────────────────────
  type AiMessage = { role: "user" | "assistant"; content: string };
  let history: AiMessage[] = [];

  if (chatSessionId) {
    const { data: session } = await supabase
      .from("chat_sessions")
      .select("messages")
      .eq("id", chatSessionId)
      .single();

    if (session?.messages) {
      const storedMsgs = session.messages as StoredMessage[];
      history = storedMsgs
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));
    }
  }

  // ── Step 6: Ensure session exists ─────────────────────────────────────────
  let sessionId = chatSessionId ?? null;

  if (!sessionId) {
    const { data: newSession } = await supabase
      .from("chat_sessions")
      .insert({
        user_id: user.id,
        knowledge_ids: knowledgeIds,
        messages: [],
      })
      .select("id")
      .single();
    sessionId = newSession?.id ?? null;
  }

  // ── Step 7: Stream response via UI message stream ──────────────────────────
  const model = getLLM();
  const systemPrompt = promptSettings.system;

const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const textPartId = generateId();
      writer.write({ type: "text-start", id: textPartId });

      const result = streamText({
        model,
        system: systemPrompt,
        messages: [
          ...history,
          {
            role: "user" as const,
            content: contextBlock + "Question: " + currentUserMessage,
          },
        ],
      });

      for await (const delta of result.textStream) {
        writer.write({ type: "text-delta", delta, id: textPartId });
      }

      writer.write({ type: "text-end", id: textPartId });

      // ── Post-stream: save to DB + Langfuse ──────────────────────────────────
      const fullText = await result.text;

      // Save messages to session
      if (sessionId) {
        const { data: session } = await supabase
          .from("chat_sessions")
          .select("messages, title")
          .eq("id", sessionId)
          .single();

        const existingMessages = (session?.messages as StoredMessage[]) ?? [];
        const newMessages: StoredMessage[] = [
          ...existingMessages,
          { role: "user", content: currentUserMessage },
          { role: "assistant", content: fullText, citations },
        ];

        const updates: Record<string, unknown> = {
          messages: newMessages,
          knowledge_ids: knowledgeIds,
        };

        // Auto-generate title from first exchange
        if (!session?.title && existingMessages.length === 0) {
          try {
            const titleResult = streamText({
              model,
              messages: [
                {
                  role: "user",
                  content: `Summarize this question in 5 words or less (no punctuation, no quotes): ${currentUserMessage}`,
                },
              ],
            });
            const titleText = await titleResult.text;
            updates.title = titleText.trim().replace(/["'.]/g, "").slice(0, 60);
          } catch {
            updates.title = currentUserMessage.slice(0, 40);
          }
        }

        await supabase
          .from("chat_sessions")
          .update(updates)
          .eq("id", sessionId);
      }

      // Langfuse trace
      try {
        const langfuse = getLangfuse();
        const latencyMs = Date.now() - startTime;

        // Full messages sent to the LLM (what Langfuse calls "input")
        const llmInput = [
          { role: "system", content: systemPrompt },
          ...history.map((m) => ({ role: m.role, content: m.content })),
          { role: "user", content: contextBlock + "Question: " + currentUserMessage },
        ];

        const trace = langfuse.trace({
          name: "rag-chat",
          userId: user.id,
          sessionId: sessionId ?? undefined,
          input: currentUserMessage,
          output: fullText,
          metadata: {
            embedding_model: embeddingSettings.model,
            chunks_retrieved: retrievedChunks.length,
            knowledge_ids: knowledgeIds,
            latency_ms: latencyMs,
          },
        });

        // Generation span: full LLM call with system prompt + context + response
        trace.generation({
          name: "llm-response",
          model: process.env.LLM_MODEL ?? "unknown",
          input: llmInput,
          output: fullText,
          metadata: {
            latency_ms: latencyMs,
            chunks_retrieved: retrievedChunks.length,
            retrieved_chunks: retrievedChunks.map((c) => ({
              chunk_id: c.id,
              filename: c.filename,
              similarity: c.similarity,
              content: c.content,
            })),
          },
        });

        langfuse.flushAsync().catch(() => {});
      } catch {
        // Tracing errors must never break the response
      }
    },
    onError: (error) => {
      console.error("Stream error:", error);
      return "An error occurred while generating the response.";
    },
  });

  return createUIMessageStreamResponse({
    stream,
    headers: {
      "x-chat-session-id": sessionId ?? "",
    },
  });
}
