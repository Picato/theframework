import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { Type } from "@sinclair/typebox";
import { supabase } from "../lib/supabase.js";

const StatusParams = Type.Object({
  documentId: Type.String({ format: "uuid" }),
});

const StatusResponse = Type.Object({
  document_id: Type.String(),
  status: Type.Union([
    Type.Literal("pending"),
    Type.Literal("processing"),
    Type.Literal("ready"),
    Type.Literal("error"),
  ]),
  chunks_count: Type.Optional(Type.Number()),
  error_message: Type.Optional(Type.String()),
  processing_time_ms: Type.Optional(Type.Number()),
});

const ErrorResponse = Type.Object({
  error: Type.String(),
  message: Type.String(),
});

export const statusRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    "/status/:documentId",
    {
      onRequest: [fastify.verifyApiKey],
      schema: {
        params: StatusParams,
        response: {
          200: StatusResponse,
          401: ErrorResponse,
          404: ErrorResponse,
        },
        tags: ["processing"],
        summary: "Get processing status for a document",
      },
    },
    async (request, reply) => {
      const { documentId } = request.params;

      const { data: doc, error } = await supabase
        .from("documents")
        .select("id, status, metadata")
        .eq("id", documentId)
        .single<{
          id: string;
          status: "pending" | "processing" | "ready" | "error";
          metadata: Record<string, unknown>;
        }>();

      if (error || !doc) {
        return reply.code(404).send({
          error: "Not Found",
          message: `Document ${documentId} not found`,
        });
      }

      return reply.code(200).send({
        document_id: doc.id,
        status: doc.status,
        chunks_count: doc.metadata.chunks_count as number | undefined,
        error_message: doc.metadata.error as string | undefined,
        processing_time_ms: doc.metadata.processing_time_ms as number | undefined,
      });
    }
  );
};
