"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { saveSetting } from "@/app/(dashboard)/admin/actions";

// ── Types ─────────────────────────────────────────────────────────────────────

interface EmbeddingConfig {
  provider: string;
  model: string;
  dimensions: number;
}

interface PromptConfig {
  system: string;
}

interface ChunkConfig {
  strategy: string;
  chunk_size: number;
  overlap: number;
}

interface ChunkingConfig {
  pdf: ChunkConfig;
  docx: ChunkConfig;
  txt: ChunkConfig;
  html: ChunkConfig;
  markdown: ChunkConfig;
  default: ChunkConfig;
}

interface RetrievalConfig {
  match_threshold: number;
  match_count: number;
}

interface RagConfigFormProps {
  embedding: EmbeddingConfig;
  promptTemplate: PromptConfig;
  chunking: ChunkingConfig;
  retrieval: RetrievalConfig;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const CONTENT_TYPES: Array<keyof ChunkingConfig> = ["pdf", "docx", "txt", "html", "markdown", "default"];

const CONTENT_TYPE_LABELS: Record<keyof ChunkingConfig, string> = {
  pdf: "PDF",
  docx: "DOCX",
  txt: "TXT",
  html: "HTML",
  markdown: "Markdown",
  default: "Default",
};

const STRATEGIES = [
  { value: "page_split",       label: "Page Split" },
  { value: "paragraph_merge",  label: "Paragraph Merge" },
  { value: "heading_sections", label: "Heading Sections" },
  { value: "fixed_size",       label: "Fixed Size" },
];

const DIMENSIONS_OPTIONS = ["768", "1536", "3072"];

const DEFAULT_SYSTEM_PROMPT =
  `You are a helpful AI assistant for an enterprise platform.\n` +
  `You answer questions based strictly on the provided document excerpts (context).\n\n` +
  `Rules:\n` +
  `- Only answer based on the provided context.\n` +
  `- If the context does not contain enough information, say so clearly.\n` +
  `- Cite your sources by referencing document names and chunk indices.\n` +
  `- Be concise and professional.\n` +
  `- Do not hallucinate or add information not present in the context.\n\n` +
  `When citing, use the format: [Source: <document_name>, chunk <chunk_index>]`;

// ── Component ─────────────────────────────────────────────────────────────────

export function RagConfigForm({
  embedding: initialEmbedding,
  promptTemplate: initialPrompt,
  chunking: initialChunking,
  retrieval: initialRetrieval,
}: RagConfigFormProps): React.JSX.Element {
  const [isPending, startTransition] = useTransition();

  // Section 1 — Embedding
  const [embProvider, setEmbProvider] = useState(initialEmbedding.provider);
  const [embModel, setEmbModel] = useState(initialEmbedding.model);
  const [embDimensions, setEmbDimensions] = useState(String(initialEmbedding.dimensions));

  // Section 2 — Prompt
  const [systemPrompt, setSystemPrompt] = useState(initialPrompt.system);

  // Section 3 — Chunking
  const [chunkConfig, setChunkConfig] = useState<ChunkingConfig>(initialChunking);

  // Section 4 — Retrieval
  const [matchThreshold, setMatchThreshold] = useState(String(initialRetrieval.match_threshold));
  const [matchCount, setMatchCount] = useState(String(initialRetrieval.match_count));

  // ── Handlers ────────────────────────────────────────────────────────────────

  function saveEmbedding(): void {
    startTransition(async () => {
      try {
        await saveSetting("embedding", {
          provider: embProvider,
          model: embModel,
          dimensions: Number(embDimensions),
        });
        toast.success("Embedding config saved.");
      } catch {
        toast.error("Failed to save embedding config.");
      }
    });
  }

  function savePrompt(): void {
    startTransition(async () => {
      try {
        await saveSetting("prompt_template", { system: systemPrompt });
        toast.success("Prompt template saved.");
      } catch {
        toast.error("Failed to save prompt template.");
      }
    });
  }

  function saveChunking(): void {
    startTransition(async () => {
      try {
        await saveSetting("chunking", chunkConfig);
        toast.success("Chunking config saved.");
      } catch {
        toast.error("Failed to save chunking config.");
      }
    });
  }

  function saveRetrieval(): void {
    startTransition(async () => {
      try {
        await saveSetting("retrieval", {
          match_threshold: Number(matchThreshold),
          match_count: Number(matchCount),
        });
        toast.success("Retrieval config saved.");
      } catch {
        toast.error("Failed to save retrieval config.");
      }
    });
  }

  function updateChunk<K extends keyof ChunkConfig>(
    type: keyof ChunkingConfig,
    field: K,
    raw: string
  ): void {
    setChunkConfig((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        [field]: field === "strategy" ? raw : Number(raw) || 0,
      },
    }));
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-6 max-w-3xl">

      {/* Section 1 — Embedding Model */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Embedding Model</CardTitle>
          <CardDescription>
            Provider and model used to generate document vectors. Changing this requires
            re-processing all documents.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label>Provider</Label>
              <Select value={embProvider} onValueChange={setEmbProvider}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="gemini">Gemini</SelectItem>
                  <SelectItem value="openai">OpenAI</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="emb-model">Model</Label>
              <Input
                id="emb-model"
                value={embModel}
                onChange={(e) => setEmbModel(e.target.value)}
                placeholder="e.g. gemini-embedding-2-preview"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>Dimensions</Label>
              <Select value={embDimensions} onValueChange={setEmbDimensions}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DIMENSIONS_OPTIONS.map((d) => (
                    <SelectItem key={d} value={d}>{d}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex justify-end">
            <Button size="sm" onClick={saveEmbedding} disabled={isPending}>
              Save
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Section 2 — Prompt Template */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">System Prompt Template</CardTitle>
          <CardDescription>
            The system prompt injected into every RAG chat request.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            rows={10}
            className="font-mono text-sm"
            placeholder="Enter system prompt..."
          />
          <div className="flex justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSystemPrompt(DEFAULT_SYSTEM_PROMPT)}
            >
              Reset to default
            </Button>
            <Button size="sm" onClick={savePrompt} disabled={isPending}>
              Save
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Section 3 — Chunking Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Chunking Configuration</CardTitle>
          <CardDescription>
            Controls how documents are split into chunks for each content type.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-28">Content Type</TableHead>
                  <TableHead>Strategy</TableHead>
                  <TableHead className="w-36">Chunk Size (tokens)</TableHead>
                  <TableHead className="w-32">Overlap (tokens)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {CONTENT_TYPES.map((type) => (
                  <TableRow key={type}>
                    <TableCell className="font-medium text-sm">
                      {CONTENT_TYPE_LABELS[type]}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={chunkConfig[type].strategy}
                        onValueChange={(v) => updateChunk(type, "strategy", v)}
                      >
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STRATEGIES.map((s) => (
                            <SelectItem key={s.value} value={s.value}>
                              {s.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min={50}
                        max={4096}
                        className="h-8 text-sm"
                        value={chunkConfig[type].chunk_size}
                        onChange={(e) => updateChunk(type, "chunk_size", e.target.value)}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min={0}
                        max={512}
                        className="h-8 text-sm"
                        value={chunkConfig[type].overlap}
                        onChange={(e) => updateChunk(type, "overlap", e.target.value)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex justify-end">
            <Button size="sm" onClick={saveChunking} disabled={isPending}>
              Save
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Section 4 — Retrieval Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Retrieval Settings</CardTitle>
          <CardDescription>
            Controls how many chunks are retrieved and the minimum similarity required.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="match-threshold">
                Match Threshold
                <span className="ml-1.5 font-normal text-muted-foreground text-xs">
                  (0.0 – 1.0, higher = stricter)
                </span>
              </Label>
              <Input
                id="match-threshold"
                type="number"
                min="0"
                max="1"
                step="0.05"
                value={matchThreshold}
                onChange={(e) => setMatchThreshold(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="match-count">
                Max Chunks
                <span className="ml-1.5 font-normal text-muted-foreground text-xs">
                  (chunks returned per query)
                </span>
              </Label>
              <Input
                id="match-count"
                type="number"
                min="1"
                max="50"
                step="1"
                value={matchCount}
                onChange={(e) => setMatchCount(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button size="sm" onClick={saveRetrieval} disabled={isPending}>
              Save
            </Button>
          </div>
        </CardContent>
      </Card>

    </div>
  );
}
