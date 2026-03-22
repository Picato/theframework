import type { LangfuseTraceClient } from "langfuse";
import { getLangfuse } from "./client";

export interface TraceOptions {
  name: string;
  userId?: string;
  sessionId?: string;
  metadata?: Record<string, unknown>;
  tags?: string[];
}

export interface GenerationOptions {
  name: string;
  model: string;
  input: unknown;
  output?: unknown;
  metadata?: Record<string, unknown>;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

/**
 * Create a Langfuse trace and run the provided function within it.
 * Automatically flushes on completion.
 */
export async function withTrace<T>(
  options: TraceOptions,
  fn: (trace: LangfuseTraceClient) => Promise<T>
): Promise<T> {
  const langfuse = getLangfuse();
  const trace = langfuse.trace({
    name: options.name,
    userId: options.userId,
    sessionId: options.sessionId,
    metadata: options.metadata,
    tags: options.tags,
  });

  try {
    const result = await fn(trace);
    return result;
  } finally {
    // Non-blocking flush
    langfuse.flushAsync().catch(() => {});
  }
}

/**
 * Log a generation (LLM call) on an existing trace.
 */
export async function logGeneration(
  trace: LangfuseTraceClient,
  options: GenerationOptions
): Promise<void> {
  trace.generation({
    name: options.name,
    model: options.model,
    input: options.input,
    output: options.output,
    metadata: options.metadata,
    usage: options.usage
      ? {
          promptTokens: options.usage.promptTokens,
          completionTokens: options.usage.completionTokens,
          totalTokens: options.usage.totalTokens,
        }
      : undefined,
  });
}
