import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from "fastify";
import fp from "fastify-plugin";

/**
 * API key auth plugin.
 * Adds a `verifyApiKey` decorator to Fastify — call it in any route
 * that should require the shared PROCESSOR_API_KEY secret.
 */
const authPluginHandler: FastifyPluginAsync = async (fastify) => {
  fastify.decorate(
    "verifyApiKey",
    async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
      const key = request.headers["x-api-key"];
      const expected = process.env.PROCESSOR_API_KEY;

      if (!expected || key !== expected) {
        reply.code(401).send({ error: "Unauthorized", message: "Invalid API key" });
      }
    }
  );
};

export const authPlugin = fp(authPluginHandler, {
  name: "auth",
  fastify: "5.x",
});

// ── Type augmentation ─────────────────────────────────────────
declare module "fastify" {
  interface FastifyInstance {
    verifyApiKey: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}
