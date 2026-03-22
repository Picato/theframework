export interface ToolResult {
  toolName: string;
  input: Record<string, unknown>;
  output: string;
  requiresApproval: boolean;
}

export interface AgentResult {
  response: string;
  actions: ToolResult[];
  requiresApproval: boolean;
}

export interface AgentContext {
  userId: string;
  sessionId?: string;
  knowledgeIds: string[];
}

/**
 * Agent orchestrator abstraction.
 * Concrete implementation in Phase 3.
 */
export interface AgentOrchestrator {
  execute(task: string, context: AgentContext): Promise<AgentResult>;
}

/**
 * Tool interface — each capability the agent can invoke.
 */
export interface AgentTool {
  readonly name: string;
  readonly description: string;
  /** Whether this tool needs human approval before executing */
  readonly requiresApproval: boolean;
  run(input: Record<string, unknown>, context: AgentContext): Promise<string>;
}
