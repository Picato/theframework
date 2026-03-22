import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { Type } from "@sinclair/typebox";

const AgentExecuteBody = Type.Object({
  task: Type.String({ minLength: 1 }),
  knowledge_ids: Type.Optional(Type.Array(Type.String({ format: "uuid" }))),
  user_id: Type.String({ format: "uuid" }),
  session_id: Type.Optional(Type.String()),
});

const ToolAction = Type.Object({
  tool: Type.String(),
  input: Type.Record(Type.String(), Type.Unknown()),
  output: Type.String(),
  requires_approval: Type.Boolean(),
});

const AgentExecuteResponse = Type.Object({
  result: Type.String(),
  actions_taken: Type.Array(ToolAction),
  requires_approval: Type.Boolean(),
  session_id: Type.Optional(Type.String()),
});

const ErrorResponse = Type.Object({
  error: Type.String(),
  message: Type.String(),
});

export const agentRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post(
    "/agent/execute",
    {
      onRequest: [fastify.verifyApiKey],
      schema: {
        body: AgentExecuteBody,
        response: {
          200: AgentExecuteResponse,
          401: ErrorResponse,
          500: ErrorResponse,
        },
        tags: ["agent"],
        summary: "Execute an AI agent task",
        description:
          "Runs the agent orchestrator: plan → execute tools → " +
          "optionally pause for human approval → return result.",
      },
    },
    async (request, reply) => {
      const { task, user_id, session_id } = request.body;

      request.log.info({ task, user_id }, "Agent execution requested");

      // TODO Phase 3:
      // 1. Initialise AgentOrchestrator with tool registry
      // 2. Build execution plan from task description
      // 3. Execute tools sequentially (search_knowledge, query_database, etc.)
      // 4. For tools that require_approval: pause and return requires_approval=true
      // 5. Persist session_id for multi-turn conversations
      // 6. Wrap entire execution in Langfuse trace

      return reply.code(200).send({
        result: "Agent execution not yet implemented — Phase 3",
        actions_taken: [],
        requires_approval: false,
        session_id,
      });
    }
  );
};
