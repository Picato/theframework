import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { Type } from "@sinclair/typebox";
import { processDocument } from "../jobs/document-processor.js";

const ProcessBody = Type.Object({
  document_id: Type.String({ format: "uuid" }),
});

const ProcessResponse = Type.Object({
  document_id: Type.String(),
  status: Type.Union([
    Type.Literal("accepted"),
    Type.Literal("already_processing"),
  ]),
  message: Type.Optional(Type.String()),
});

const ErrorResponse = Type.Object({
  error: Type.String(),
  message: Type.String(),
});

export const processRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post(
    "/process/document",
    {
      onRequest: [fastify.verifyApiKey],
      schema: {
        body: ProcessBody,
        response: {
          202: ProcessResponse,
          401: ErrorResponse,
          500: ErrorResponse,
        },
        tags: ["processing"],
        summary: "Trigger document processing pipeline",
        description:
          "Accepts a document_id, reads config from the settings table, " +
          "downloads from Supabase Storage, parses → chunks → embeds → stores. " +
          "Processing runs asynchronously; use GET /api/v1/status/:documentId to poll.",
      },
    },
    async (request, reply) => {
      const { document_id } = request.body;

      request.log.info({ document_id }, "Document processing trigger received");

      // Fire and forget — client polls for status
      processDocument(document_id).catch((err: unknown) => {
        request.log.error({ document_id, err }, "Document processing failed");
      });

      return reply.code(202).send({
        document_id,
        status: "accepted",
        message: "Processing started. Poll /api/v1/status/:documentId for updates.",
      });
    }
  );
};
