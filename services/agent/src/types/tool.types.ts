import type { z } from "zod";
import type { CoreTool } from "ai";

export interface ToolDefinition {
  name: string;
  description: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schema: z.ZodType<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  execute: (args: any, context: ToolContext) => Promise<ToolResult>;
}

export interface ToolContext {
  agentId: string;
  userId: string;
  conversationId: string;
}

export interface ToolResult {
  success: boolean;
  data: unknown;
  error?: string;
}

// Map of tool name → Vercel AI SDK CoreTool
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ToolMap = Record<string, CoreTool<any, any>>;
