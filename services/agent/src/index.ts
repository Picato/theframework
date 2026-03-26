import "dotenv/config"; // must be first — loads .env before any other module reads process.env
import Fastify from "fastify";
import { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";

import { authPlugin } from "./plugins/auth.js";
import { corsPlugin } from "./plugins/cors.js";
import { healthRoute } from "./routes/health.js";
import { chatRoute } from "./routes/chat.js";
import { agentsRoute } from "./routes/agents.js";
import { conversationsRoute } from "./routes/conversations.js";
import { memoryRoute } from "./routes/memory.js";
import { telegramRoute } from "./routes/telegram.js";
import { config } from "./config.js";

const isDev = config.nodeEnv !== "production";

const app = Fastify({
  logger: isDev
    ? { transport: { target: "pino-pretty", options: { colorize: true } } }
    : true,
}).withTypeProvider<TypeBoxTypeProvider>();

// ── Plugins ────────────────────────────────────────────────────────────────────
await app.register(corsPlugin);
await app.register(authPlugin);

// ── Routes ─────────────────────────────────────────────────────────────────────
await app.register(healthRoute);
await app.register(chatRoute);
await app.register(agentsRoute);
await app.register(conversationsRoute);
await app.register(memoryRoute);
await app.register(telegramRoute);

// ── Start ───────────────────────────────────────────────────────────────────────
try {
  await app.listen({ host: config.host, port: config.port });
  app.log.info(`Agent service listening on port ${config.port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
