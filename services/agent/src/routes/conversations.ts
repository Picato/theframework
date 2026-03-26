import { Type } from "@sinclair/typebox";
import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { supabase } from "../lib/supabase.js";

const UserIdQuery = Type.Object({
  user_id: Type.String(),
});

export const conversationsRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  // GET /api/conversations
  fastify.get(
    "/api/conversations",
    {
      schema: { querystring: UserIdQuery },
      onRequest: [fastify.verifyApiKey],
    },
    async (request) => {
      const { user_id } = request.query;

      const { data: conversations } = await supabase
        .from("agent_conversations")
        .select("id, title, channel, status, created_at, updated_at")
        .eq("user_id", user_id)
        .eq("status", "active")
        .order("updated_at", { ascending: false })
        .limit(50);

      return { conversations: conversations ?? [] };
    }
  );

  // GET /api/conversations/:id
  fastify.get(
    "/api/conversations/:id",
    {
      schema: {
        querystring: UserIdQuery,
        params: Type.Object({ id: Type.String() }),
      },
      onRequest: [fastify.verifyApiKey],
    },
    async (request, reply) => {
      const { user_id } = request.query;
      const { id } = request.params;

      const { data: conversation } = await supabase
        .from("agent_conversations")
        .select("*")
        .eq("id", id)
        .eq("user_id", user_id)
        .single();

      if (!conversation) return reply.code(404).send({ error: "Conversation not found" });

      const { data: messages } = await supabase
        .from("agent_messages")
        .select("*")
        .eq("conversation_id", id)
        .order("created_at", { ascending: true });

      return { conversation, messages: messages ?? [] };
    }
  );

  // DELETE /api/conversations/:id
  fastify.delete(
    "/api/conversations/:id",
    {
      schema: {
        querystring: UserIdQuery,
        params: Type.Object({ id: Type.String() }),
      },
      onRequest: [fastify.verifyApiKey],
    },
    async (request, reply) => {
      const { user_id } = request.query;
      const { id } = request.params;

      const { error } = await supabase
        .from("agent_conversations")
        .update({ status: "archived" })
        .eq("id", id)
        .eq("user_id", user_id);

      if (error) return reply.code(500).send({ error: "Failed to archive conversation" });
      return { success: true };
    }
  );
};
