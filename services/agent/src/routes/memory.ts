import { Type } from "@sinclair/typebox";
import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { supabase } from "../lib/supabase.js";
import { listMemory, deleteMemoryEntry } from "../engine/memory-manager.js";

const UserIdQuery = Type.Object({
  user_id: Type.String(),
  limit: Type.Optional(Type.Number()),
  offset: Type.Optional(Type.Number()),
});

export const memoryRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  // GET /api/memory
  fastify.get(
    "/api/memory",
    {
      schema: { querystring: UserIdQuery },
      onRequest: [fastify.verifyApiKey],
    },
    async (request, reply) => {
      const { user_id, limit = 20, offset = 0 } = request.query;

      const { data: agent } = await supabase
        .from("agents")
        .select("id")
        .eq("user_id", user_id)
        .eq("agent_type", "personal")
        .single();

      if (!agent) return reply.code(404).send({ error: "Agent not found" });

      const result = await listMemory(agent.id, { limit, offset });
      return result;
    }
  );

  // DELETE /api/memory/:id
  fastify.delete(
    "/api/memory/:id",
    {
      schema: {
        querystring: Type.Object({ user_id: Type.String() }),
        params: Type.Object({ id: Type.String() }),
      },
      onRequest: [fastify.verifyApiKey],
    },
    async (request, reply) => {
      const { user_id } = request.query;
      const { id } = request.params;

      const { data: agent } = await supabase
        .from("agents")
        .select("id")
        .eq("user_id", user_id)
        .eq("agent_type", "personal")
        .single();

      if (!agent) return reply.code(404).send({ error: "Agent not found" });

      await deleteMemoryEntry(id, agent.id);
      return { success: true };
    }
  );
};
