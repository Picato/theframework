import { Header } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { RagConfigForm } from "@/components/admin/RagConfigForm";

// Default values used when a settings row has not been seeded yet
const DEFAULT_EMBEDDING = {
  provider: "gemini",
  model: "gemini-embedding-2-preview",
  dimensions: 1536,
};

const DEFAULT_PROMPT = {
  system:
    `You are a helpful AI assistant for an enterprise platform.\n` +
    `You answer questions based strictly on the provided document excerpts (context).\n\n` +
    `Rules:\n` +
    `- Only answer based on the provided context.\n` +
    `- If the context does not contain enough information, say so clearly.\n` +
    `- Cite your sources by referencing document names and chunk indices.\n` +
    `- Be concise and professional.\n` +
    `- Do not hallucinate or add information not present in the context.\n\n` +
    `When citing, use the format: [Source: <document_name>, chunk <chunk_index>]`,
};

const DEFAULT_CHUNKING = {
  pdf:      { strategy: "page_split",       chunk_size: 500, overlap: 50 },
  docx:     { strategy: "heading_sections", chunk_size: 500, overlap: 50 },
  txt:      { strategy: "fixed_size",       chunk_size: 500, overlap: 50 },
  html:     { strategy: "heading_sections", chunk_size: 500, overlap: 50 },
  markdown: { strategy: "heading_sections", chunk_size: 500, overlap: 50 },
  default:  { strategy: "fixed_size",       chunk_size: 500, overlap: 50 },
};

export default async function RagConfigPage(): Promise<React.JSX.Element> {
  const supabase = await createClient();

  const DEFAULT_RETRIEVAL = { match_threshold: 0.4, match_count: 10 };

  const { data: rows } = await supabase
    .from("settings")
    .select("key, value")
    .in("key", ["embedding", "prompt_template", "chunking", "retrieval"]);

  const byKey = Object.fromEntries((rows ?? []).map((r) => [r.key, r.value]));

  const embedding = (byKey.embedding as typeof DEFAULT_EMBEDDING) ?? DEFAULT_EMBEDDING;
  const promptTemplate = (byKey.prompt_template as typeof DEFAULT_PROMPT) ?? DEFAULT_PROMPT;
  const chunking = (byKey.chunking as typeof DEFAULT_CHUNKING) ?? DEFAULT_CHUNKING;
  const retrieval = (byKey.retrieval as typeof DEFAULT_RETRIEVAL) ?? DEFAULT_RETRIEVAL;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Header
        title="RAG Configuration"
        description="Embedding model, system prompt, chunking strategy, and retrieval settings"
      />
      <div className="flex-1 overflow-auto p-6">
        <RagConfigForm
          embedding={embedding}
          promptTemplate={promptTemplate}
          chunking={chunking}
          retrieval={retrieval}
        />
      </div>
    </div>
  );
}
