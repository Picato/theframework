# Langfuse Integration — Sequence Diagram

Hệ thống gọi Langfuse qua **2 flow độc lập**: RAG Chat (Next.js/Vercel) và Document Processing (Fastify processor).

---

## Flow 1 — RAG Chat

```mermaid
sequenceDiagram
    autonumber

    participant Client as 🖥️ Browser / Chat UI
    participant ChatRoute as ⚡ POST /api/chat<br/>(Next.js route.ts)
    participant Supabase as 🗄️ Supabase<br/>(DB + pgvector)
    participant GeminiEmbed as 🔢 Gemini Embedding 2
    participant LLM as 🤖 LLM<br/>(Claude / OpenAI)
    participant Langfuse as 📊 Langfuse Cloud

    Client->>ChatRoute: POST { messages, knowledgeIds, chatSessionId }

    ChatRoute->>Supabase: getUser() — verify session
    ChatRoute->>Supabase: getSettings()
    Supabase-->>ChatRoute: settings

    ChatRoute->>GeminiEmbed: embedText(userMessage)
    GeminiEmbed-->>ChatRoute: queryVector[1536]

    ChatRoute->>Supabase: rpc("match_chunks", { queryVector, knowledgeIds })
    Note right of Supabase: RLS tự filter theo quyền user
    Supabase-->>ChatRoute: retrievedChunks[]

    ChatRoute->>Supabase: SELECT chat_sessions (load history)
    Supabase-->>ChatRoute: history messages

    ChatRoute->>LLM: streamText({ system, messages })
    LLM-->>Client: ⚡ streaming text (SSE, real-time)
    LLM-->>ChatRoute: fullText (sau khi stream kết thúc)

    ChatRoute->>Supabase: UPDATE chat_sessions (lưu messages + citations)

    Note over ChatRoute,Langfuse: ── Sau stream: Langfuse tracing (non-blocking) ──

    ChatRoute->>Langfuse: getLangfuse() — singleton init
    ChatRoute->>Langfuse: langfuse.trace({<br/>  name: "rag-chat",<br/>  userId, sessionId,<br/>  input: userMessage,<br/>  output: fullText,<br/>  metadata: { embedding_model, chunks_retrieved, latency_ms }<br/>})
    ChatRoute->>Langfuse: trace.generation({<br/>  name: "llm-response",<br/>  model: LLM_MODEL,<br/>  input: [system + history + context],<br/>  output: fullText<br/>})
    ChatRoute->>Langfuse: langfuse.flushAsync() 🔥 fire & forget
    Langfuse-->>Langfuse: HTTP POST /api/public/ingestion (batch)

    ChatRoute-->>Client: ✅ Done (x-chat-session-id header)
```

### Thứ tự gọi Langfuse (Flow 1)

| Bước | Gọi gì | Ghi gì |
|------|---------|--------|
| 1 | `getLangfuse()` | Khởi tạo singleton client |
| 2 | `langfuse.trace()` | userId, sessionId, input/output, latency |
| 3 | `trace.generation()` | Full prompt + completion + model name |
| 4 | `langfuse.flushAsync()` | Gửi batch lên cloud, không block response |

---

## Flow 2 — Document Processing

```mermaid
sequenceDiagram
    autonumber

    participant WebApp as ⚡ Next.js (POST /api/process)
    participant Processor as 🔧 Fastify Processor<br/>(processDocument)
    participant Supabase as 🗄️ Supabase Storage + DB
    participant GeminiEmbed as 🔢 Gemini Embedding 2
    participant Langfuse as 📊 Langfuse Cloud

    WebApp->>Processor: POST /process { documentId } + API-Key

    Processor->>Langfuse: getLangfuse() — singleton (flushAt: 1)
    Processor->>Langfuse: langfuse.trace({<br/>  name: "document-processing",<br/>  metadata: { document_id }<br/>})
    Langfuse-->>Processor: trace object

    Processor->>Supabase: SELECT documents WHERE id = documentId
    Processor->>Supabase: UPDATE status = "processing"

    rect rgb(240, 248, 255)
        Note over Processor,Langfuse: span: load-settings
        Processor->>Langfuse: trace.span({ name: "load-settings" })
        Processor->>Supabase: getSettings(embedding, chunking)
        Supabase-->>Processor: settings
        Processor->>Langfuse: settingsSpan.end()
    end

    Processor->>Langfuse: trace.update({ content_type, pipeline, embedding_model })

    rect rgb(240, 255, 240)
        Note over Processor,Langfuse: span: download-file
        Processor->>Langfuse: trace.span({ name: "download-file" })
        Processor->>Supabase: storage.download(file_path)
        Supabase-->>Processor: fileBuffer
        Processor->>Langfuse: downloadSpan.end({ bytes })
    end

    alt Text pipeline (PDF / DOCX / TXT / HTML / MD)

        rect rgb(255, 248, 240)
            Note over Processor,Langfuse: span: parse
            Processor->>Langfuse: trace.span({ name: "parse" })
            Processor->>Processor: parseDocument(buffer, contentType)
            Processor->>Langfuse: parseSpan.end({ segments })
        end

        rect rgb(255, 240, 255)
            Note over Processor,Langfuse: span: chunk
            Processor->>Langfuse: trace.span({ name: "chunk" })
            Processor->>Processor: chunkContent(segments, config)
            Processor->>Langfuse: chunkSpan.end({ chunks_count })
        end

        rect rgb(255, 255, 220)
            Note over Processor,Langfuse: span: embed
            Processor->>Langfuse: trace.span({ name: "embed" })
            loop Mỗi chunk
                Processor->>GeminiEmbed: embedText(chunk.content)
                GeminiEmbed-->>Processor: vector[1536]
            end
            Processor->>Langfuse: embedSpan.end({ chunks_embedded })
        end

    else Image pipeline (image/*)

        rect rgb(255, 255, 220)
            Note over Processor,Langfuse: span: embed-image
            Processor->>Langfuse: trace.span({ name: "embed-image" })
            Processor->>GeminiEmbed: embedImage(buffer, contentType)
            GeminiEmbed-->>Processor: vector[1536]
            Processor->>Langfuse: embedSpan.end()
        end

    end

    rect rgb(220, 255, 255)
        Note over Processor,Langfuse: span: store-chunks
        Processor->>Langfuse: trace.span({ name: "store-chunks" })
        Processor->>Supabase: INSERT document_chunks[] (batch 100)
        Processor->>Langfuse: storeSpan.end({ chunks_stored })
    end

    Processor->>Supabase: UPDATE documents SET status = "ready"
    Processor->>Langfuse: trace.update({ chunks_count, processing_time_ms, status: "ready" })

    Processor->>Langfuse: langfuse.flushAsync() ⏳ await (blocking)
    Langfuse-->>Langfuse: HTTP POST /api/public/ingestion<br/>(trace + tất cả spans)

    Processor-->>WebApp: ✅ 200 OK
```

### Thứ tự gọi Langfuse (Flow 2)

| Bước | Gọi gì | Ghi gì |
|------|---------|--------|
| 1 | `getLangfuse()` | Singleton, `flushAt: 1` (flush ngay mỗi event) |
| 2 | `langfuse.trace()` | document_id, bắt đầu pipeline |
| 3 | `trace.span("load-settings")` | Thời gian load config |
| 4 | `trace.update()` | content_type, pipeline, embedding_model |
| 5 | `trace.span("download-file")` | Bytes downloaded, latency |
| 6 | `trace.span("parse")` | Số segments parse được |
| 7 | `trace.span("chunk")` | Số chunks tạo ra |
| 8 | `trace.span("embed")` | Số vectors tạo ra (hoặc `"embed-image"`) |
| 9 | `trace.span("store-chunks")` | Số chunks lưu vào pgvector |
| 10 | `trace.update()` | Tổng kết: chunks_count, processing_time_ms |
| 11 | `langfuse.flushAsync()` | **Await** — đảm bảo mọi span được gửi trước khi job kết thúc |

---

## So sánh 2 flow

| | RAG Chat (Next.js) | Document Processing (Fastify) |
|---|---|---|
| **File** | `app/api/chat/route.ts` | `services/processor/src/jobs/document-processor.ts` |
| **Langfuse client** | `lib/langfuse/client.ts` | `lib/langfuse.ts` |
| **flushAt** | Default (batch) | `1` (flush ngay lập tức) |
| **flushAsync** | Fire & forget | `await` (blocking) |
| **Lý do** | Serverless — không cần chờ | Long-running server — cần đảm bảo gửi đủ |
| **Loại event** | `trace` + `generation` | `trace` + nhiều `span` lồng nhau |
| **Mục đích** | Monitor cost/quality của LLM | Debug pipeline & đo latency từng bước |
