import { supabase } from "../lib/supabase.js";
import { getLangfuse } from "../lib/langfuse.js";
import { getSettings } from "../lib/settings.js";
import { createEmbeddingProvider } from "../embeddings/index.js";
import { parseDocument } from "../processors/parser.js";
import { chunkContent } from "../processors/chunker.js";
import type { EmbeddingProvider } from "../embeddings/types.js";

// ── Types ─────────────────────────────────────────────────────────────────────

interface DocumentRow {
  id: string;
  filename: string;
  content_type: string;
  file_path: string;
  status: string;
  metadata: Record<string, unknown>;
}

interface ChunkInsert {
  document_id: string;
  chunk_index: number;
  content: string;
  metadata: Record<string, unknown>;
  embedding: number[] | null;
}

// ── Main pipeline ─────────────────────────────────────────────────────────────

/**
 * Full document processing pipeline:
 * Fetch → Update status → Parse → Chunk → Embed → Store → Update status
 */
export async function processDocument(documentId: string): Promise<void> {
  const langfuse = getLangfuse();
  const startTime = Date.now();

  const trace = langfuse.trace({
    name: "document-processing",
    metadata: { document_id: documentId },
  });

  // ── 1. Fetch document record ──────────────────────────────────────────────

  const { data: doc, error: fetchError } = await supabase
    .from("documents")
    .select("id, filename, content_type, file_path, status, metadata")
    .eq("id", documentId)
    .single<DocumentRow>();

  if (fetchError || !doc) {
    throw new Error(`Document ${documentId} not found: ${fetchError?.message ?? "no data"}`);
  }

  if (doc.status === "processing" || doc.status === "ready") {
    // Already being handled or done
    return;
  }

  // ── 2. Update status → processing ────────────────────────────────────────

  await supabase
    .from("documents")
    .update({ status: "processing" })
    .eq("id", documentId);

  try {
    // ── 3. Load settings ────────────────────────────────────────────────────

    const settingsSpan = trace.span({ name: "load-settings" });
    const [embeddingSettings, chunkingSettings] = await Promise.all([
      getSettings("embedding"),
      getSettings("chunking"),
    ]);
    settingsSpan.end();

    // ── 4. Initialize embedding provider ───────────────────────────────────

    const embeddingProvider = createEmbeddingProvider(embeddingSettings);
    const isImage = doc.content_type.startsWith("image/");

    trace.update({
      metadata: {
        document_id: documentId,
        content_type: doc.content_type,
        embedding_model: embeddingSettings.model,
        pipeline: isImage ? "image" : "text",
      },
    });

    // ── 5. Download file from Supabase Storage ──────────────────────────────

    const downloadSpan = trace.span({ name: "download-file" });
    const { data: blob, error: downloadError } = await supabase.storage
      .from("documents")
      .download(doc.file_path);

    if (downloadError || !blob) {
      throw new Error(`Failed to download file: ${downloadError?.message ?? "no data"}`);
    }

    const fileBuffer = Buffer.from(await blob.arrayBuffer());
    downloadSpan.end({ output: { bytes: fileBuffer.length } });

    // ── 6. Route to image or text pipeline ─────────────────────────────────

    let chunkInserts: ChunkInsert[];
    let chunksCount: number;

    if (isImage) {
      chunkInserts = await runImagePipeline(
        documentId,
        fileBuffer,
        doc.content_type,
        doc.filename,
        embeddingProvider,
        trace
      );
    } else {
      const contentTypeKey = getChunkingKey(doc.content_type);
      const chunkConfig =
        chunkingSettings[contentTypeKey as keyof typeof chunkingSettings] ??
        chunkingSettings.default;

      chunkInserts = await runTextPipeline(
        documentId,
        fileBuffer,
        doc.content_type,
        doc.filename,
        chunkConfig,
        embeddingProvider,
        trace
      );
    }

    chunksCount = chunkInserts.length;

    // ── 7. Batch insert chunks into pgvector ────────────────────────────────

    const storeSpan = trace.span({ name: "store-chunks" });

    // Insert in batches of 100 to avoid payload limits
    const BATCH_SIZE = 100;
    for (let i = 0; i < chunkInserts.length; i += BATCH_SIZE) {
      const batch = chunkInserts.slice(i, i + BATCH_SIZE);
      const { error: insertError } = await supabase
        .from("document_chunks")
        .insert(batch);
      if (insertError) throw new Error(`Chunk insert failed: ${insertError.message}`);
    }

    storeSpan.end({ output: { chunks_stored: chunksCount } });

    // ── 8. Update document status → ready ──────────────────────────────────

    const processingTime = Date.now() - startTime;
    await supabase
      .from("documents")
      .update({
        status: "ready",
        metadata: {
          ...doc.metadata,
          chunks_count: chunksCount,
          processing_time_ms: processingTime,
          embedding_model: embeddingSettings.model,
        },
      })
      .eq("id", documentId);

    trace.update({
      metadata: {
        document_id: documentId,
        chunks_count: chunksCount,
        processing_time_ms: processingTime,
        status: "ready",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    // Read current retry count
    const { data: current } = await supabase
      .from("documents")
      .select("metadata")
      .eq("id", documentId)
      .single<{ metadata: Record<string, unknown> }>();

    const retryCount = ((current?.metadata?.retry_count as number) ?? 0) + 1;
    const permanentFailure = retryCount >= 3;

    await supabase
      .from("documents")
      .update({
        status: permanentFailure ? "error" : "pending",
        metadata: {
          ...(current?.metadata ?? {}),
          error: message,
          retry_count: retryCount,
        },
      })
      .eq("id", documentId);

    trace.update({ metadata: { status: "error", error: message, retry_count: retryCount } });
    throw err;
  } finally {
    await langfuse.flushAsync();
  }
}

// ── Image pipeline ────────────────────────────────────────────────────────────

async function runImagePipeline(
  documentId: string,
  buffer: Buffer,
  contentType: string,
  filename: string,
  provider: EmbeddingProvider,
  trace: ReturnType<ReturnType<typeof getLangfuse>["trace"]>
): Promise<ChunkInsert[]> {
  const embedSpan = trace.span({ name: "embed-image" });

  let embedding: number[] | null = null;
  let warning: string | undefined;

  try {
    embedding = await provider.embedImage(buffer, contentType);
  } catch (err) {
    warning = err instanceof Error ? err.message : "Image embedding failed";
    console.warn(`[processor] Image embedding warning: ${warning}`);
  }

  embedSpan.end({ output: { supported: embedding !== null } });

  const row: ChunkInsert = {
    document_id: documentId,
    chunk_index: 0,
    content: `[Image: ${filename}]`,
    metadata: {
      type: "image",
      original_filename: filename,
      content_type: contentType,
      chunk_index: 0,
      ...(warning ? { warning } : {}),
    },
    embedding,
  };

  return [row];
}

// ── Text pipeline ─────────────────────────────────────────────────────────────

async function runTextPipeline(
  documentId: string,
  buffer: Buffer,
  contentType: string,
  filename: string,
  chunkConfig: { strategy: string; chunk_size: number; overlap: number },
  provider: EmbeddingProvider,
  trace: ReturnType<ReturnType<typeof getLangfuse>["trace"]>
): Promise<ChunkInsert[]> {
  // Parse
  const parseSpan = trace.span({ name: "parse" });
  const parsed = await parseDocument(buffer, contentType);
  parseSpan.end({ output: { segments: parsed.segments.length } });

  // Chunk
  const chunkSpan = trace.span({ name: "chunk" });
  const chunks = chunkContent(parsed.segments, chunkConfig as Parameters<typeof chunkContent>[1], filename);
  chunkSpan.end({ output: { chunks: chunks.length } });

  // Embed
  const embedSpan = trace.span({ name: "embed" });
  const inserts: ChunkInsert[] = [];

  for (const chunk of chunks) {
    const embedding = await provider.embedText(chunk.content);
    inserts.push({
      document_id: documentId,
      chunk_index: chunk.chunkIndex,
      content: chunk.content,
      metadata: chunk.metadata,
      embedding,
    });
  }

  embedSpan.end({ output: { chunks_embedded: inserts.length } });

  return inserts;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getChunkingKey(contentType: string): string {
  const ct = contentType.toLowerCase();
  if (ct === "application/pdf") return "pdf";
  if (
    ct === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    ct === "application/msword"
  ) {
    return "docx";
  }
  if (ct === "text/plain") return "txt";
  if (ct === "text/html") return "html";
  if (ct === "text/markdown" || ct === "text/x-markdown") return "markdown";
  return "default";
}
