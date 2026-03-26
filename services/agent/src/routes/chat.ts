import { Type } from "@sinclair/typebox";
import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { runAgent } from "../engine/agent-engine.js";

const ChatBody = Type.Object({
  message: Type.String({ minLength: 1 }),
  conversation_id: Type.Optional(Type.String()),
  user_id: Type.String(),
  channel: Type.Optional(Type.Union([Type.Literal("web"), Type.Literal("telegram")])),
});

export const chatRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post(
    "/api/chat",
    {
      schema: { body: ChatBody },
      onRequest: [fastify.verifyApiKey],
    },
    async (request, reply) => {
      const { message, conversation_id, user_id, channel = "web" } = request.body;

      try {
        const { conversationId, stream } = await runAgent({
          userId: user_id,
          message,
          conversationId: conversation_id,
          channel,
          channelChatId: conversation_id ?? "new",
        });

        // Set SSE headers
        reply.raw.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "X-Conversation-Id": conversationId,
        });

        // Stream SSE events
        for await (const event of stream) {
          const data = JSON.stringify(event);
          reply.raw.write(`data: ${data}\n\n`);

          if (event.type === "done" || event.type === "error") {
            break;
          }
        }

        reply.raw.end();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Internal error";
        request.log.error({ err, user_id, msg }, "Agent chat error");
        if (!reply.raw.headersSent) {
          reply.code(500).send({ error: msg });
        } else {
          const errEvent = JSON.stringify({ type: "error", data: { message: msg } });
          reply.raw.write(`data: ${errEvent}\n\n`);
          reply.raw.end();
        }
      }
    }
  );
};
