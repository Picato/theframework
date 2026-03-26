import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import cors from "@fastify/cors";

const corsPluginHandler: FastifyPluginAsync = async (fastify) => {
  await fastify.register(cors, {
    origin: process.env.ALLOWED_ORIGINS?.split(",") ?? ["http://localhost:3000"],
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-api-key", "x-user-id"],
    credentials: true,
  });
};

export const corsPlugin = fp(corsPluginHandler, {
  name: "cors",
  fastify: "5.x",
});
