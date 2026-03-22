import "dotenv/config"; // must be first — loads .env before any other module reads process.env
import Fastify from "fastify";
import { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";

import { authPlugin } from "./plugins/auth.js";
import { healthRoute } from "./routes/health.js";
import { processRoute } from "./routes/process.js";
import { agentRoute } from "./routes/agent.js";
import { statusRoute } from "./routes/status.js";
import { startPolling } from "./jobs/polling.js";

const isDev = process.env.NODE_ENV !== "production";

const app = Fastify({
  logger: isDev
    ? { transport: { target: "pino-pretty", options: { colorize: true } } }
    : true,
}).withTypeProvider<TypeBoxTypeProvider>();

// ── Plugins ──────────────────────────────────────────────────
await app.register(authPlugin);

// ── Routes ───────────────────────────────────────────────────
await app.register(healthRoute);
await app.register(processRoute, { prefix: "/api/v1" });
await app.register(agentRoute, { prefix: "/api/v1" });
await app.register(statusRoute, { prefix: "/api/v1" });

// ── Start ────────────────────────────────────────────────────
const host = process.env.HOST ?? "0.0.0.0";
const port = Number(process.env.PORT ?? 8000);

try {
  await app.listen({ host, port });

  // Start background polling for pending documents
  startPolling({
    info: (msg) => app.log.info(msg),
    error: (msg, err) => app.log.error({ err }, msg),
  });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
