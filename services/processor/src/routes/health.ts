import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { Type } from "@sinclair/typebox";

const HealthResponse = Type.Object({
  status: Type.Literal("ok"),
  service: Type.String(),
  version: Type.String(),
  uptime: Type.Number(),
});

export const healthRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    "/health",
    {
      schema: {
        response: { 200: HealthResponse },
        tags: ["system"],
      },
    },
    async (_request, _reply) => {
      return {
        status: "ok" as const,
        service: "conek-processor",
        version: "0.1.0",
        uptime: process.uptime(),
      };
    }
  );
};
