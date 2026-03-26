import { Type } from "@sinclair/typebox";
import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { supabase } from "../lib/supabase.js";
import { invalidateSession } from "../engine/session-manager.js";

const UserIdQuery = Type.Object({
  user_id: Type.String(),
});

export const agentsRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  // GET /api/agents/me
  fastify.get(
    "/api/agents/me",
    {
      schema: { querystring: UserIdQuery },
      onRequest: [fastify.verifyApiKey],
    },
    async (request, reply) => {
      const { user_id } = request.query;

      const { data: agent, error } = await supabase
        .from("agents")
        .select("*")
        .eq("user_id", user_id)
        .eq("agent_type", "personal")
        .single();

      if (error || !agent) {
        return reply.code(404).send({ error: "Agent not found" });
      }

      const { data: profileFiles } = await supabase
        .from("agent_profile_files")
        .select("file_type, file_path, updated_at")
        .eq("agent_id", agent.id);

      return { agent, profile_files: profileFiles ?? [] };
    }
  );

  // PUT /api/agents/me/profile
  fastify.put(
    "/api/agents/me/profile",
    {
      schema: {
        querystring: UserIdQuery,
        body: Type.Object({
          file_type: Type.Union([
            Type.Literal("PERSONA"),
            Type.Literal("INSTRUCTION"),
            Type.Literal("CONTEXT_GUIDE"),
          ]),
          content: Type.String({ minLength: 1 }),
        }),
      },
      onRequest: [fastify.verifyApiKey],
    },
    async (request, reply) => {
      const { user_id } = request.query;
      const { file_type, content } = request.body;

      const { data: agent } = await supabase
        .from("agents")
        .select("id")
        .eq("user_id", user_id)
        .eq("agent_type", "personal")
        .single();

      if (!agent) return reply.code(404).send({ error: "Agent not found" });

      const filePath = `${agent.id}/${file_type}.md`;
      const blob = new Blob([content], { type: "text/plain" });

      const { error: uploadError } = await supabase.storage
        .from("agent-profiles")
        .upload(filePath, blob, { upsert: true });

      if (uploadError) {
        return reply.code(500).send({ error: "Failed to upload profile file" });
      }

      await supabase.from("agent_profile_files").upsert(
        {
          agent_id: agent.id,
          file_type,
          file_path: filePath,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "agent_id,file_type" }
      );

      invalidateSession(user_id);
      return { success: true, file_type, file_path: filePath };
    }
  );

  // GET /api/agents/me/profile/:fileType
  fastify.get(
    "/api/agents/me/profile/:fileType",
    {
      schema: {
        querystring: UserIdQuery,
        params: Type.Object({ fileType: Type.String() }),
      },
      onRequest: [fastify.verifyApiKey],
    },
    async (request, reply) => {
      const { user_id } = request.query;
      const { fileType } = request.params;

      const { data: agent } = await supabase
        .from("agents")
        .select("id")
        .eq("user_id", user_id)
        .eq("agent_type", "personal")
        .single();

      if (!agent) return reply.code(404).send({ error: "Agent not found" });

      const { data: profileFile } = await supabase
        .from("agent_profile_files")
        .select("file_path")
        .eq("agent_id", agent.id)
        .eq("file_type", fileType)
        .single();

      if (!profileFile?.file_path) {
        return reply.code(404).send({ error: "Profile file not found" });
      }

      const { data: fileData } = await supabase.storage
        .from("agent-profiles")
        .download(profileFile.file_path);

      if (!fileData) return reply.code(404).send({ error: "File not found in storage" });

      const content = await fileData.text();
      return { file_type: fileType, content };
    }
  );
};
