import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from "fastify";
import fp from "fastify-plugin";
import { createClient } from "@supabase/supabase-js";
import { config } from "../config.js";

/**
 * Auth plugin — two strategies:
 *
 * 1. verifyApiKey: For calls from Next.js proxy (x-api-key header)
 * 2. verifySupabaseJWT: For direct browser calls with Supabase session token
 *
 * Most routes use verifyApiKey + x-user-id header forwarded from Next.js.
 * The Telegram webhook has its own verification (Telegram token check).
 */
const authPluginHandler: FastifyPluginAsync = async (fastify) => {
  // ── API Key auth (Next.js → Agent service) ──────────────────────────
  fastify.decorate(
    "verifyApiKey",
    async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
      const key = request.headers["x-api-key"];
      if (!key || key !== config.auth.agentApiKey) {
        reply.code(401).send({ error: "Unauthorized", message: "Invalid API key" });
      }
    }
  );

  // ── Supabase JWT auth (direct browser calls) ─────────────────────────
  fastify.decorate(
    "verifySupabaseJWT",
    async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
      const authHeader = request.headers.authorization;
      if (!authHeader?.startsWith("Bearer ")) {
        reply.code(401).send({ error: "Unauthorized", message: "Missing bearer token" });
        return;
      }

      const token = authHeader.slice(7);
      const client = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const { data, error } = await client.auth.getUser(token);
      if (error || !data.user) {
        reply.code(401).send({ error: "Unauthorized", message: "Invalid token" });
        return;
      }

      // Attach user ID to request for downstream use
      (request as FastifyRequest & { userId: string }).userId = data.user.id;
    }
  );
};

export const authPlugin = fp(authPluginHandler, {
  name: "auth",
  fastify: "5.x",
});

// ── Type augmentation ─────────────────────────────────────────────────────────
declare module "fastify" {
  interface FastifyInstance {
    verifyApiKey: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    verifySupabaseJWT: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    userId?: string;
  }
}
