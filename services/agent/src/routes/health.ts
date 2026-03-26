import { Type } from "@sinclair/typebox";
import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";

const HealthResponse = Type.Object({
  status: Type.Literal("ok"),
  service: Type.String(),
  timestamp: Type.String(),
});

export const healthRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get(
    "/health",
    {
      schema: {
        response: { 200: HealthResponse },
      },
    },
    async () => ({
      status: "ok" as const,
      service: "conek-agent",
      timestamp: new Date().toISOString(),
    })
  );
};
