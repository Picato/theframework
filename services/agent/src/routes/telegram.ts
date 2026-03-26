import { Type } from "@sinclair/typebox";
import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import type { FastifyRequest } from "fastify";
import { supabase } from "../lib/supabase.js";
import { runAgent } from "../engine/agent-engine.js";
import { telegramAdapter } from "../channels/telegram-adapter.js";
import { uploadDefaultProfiles } from "../engine/session-manager.js";

// Telegram update structure (simplified)
const TelegramUpdateBody = Type.Object({
  update_id: Type.Number(),
  message: Type.Optional(
    Type.Object({
      message_id: Type.Number(),
      from: Type.Optional(
        Type.Object({
          id: Type.Number(),
          is_bot: Type.Boolean(),
          first_name: Type.String(),
          username: Type.Optional(Type.String()),
        })
      ),
      chat: Type.Object({
        id: Type.Number(),
        type: Type.String(),
      }),
      text: Type.Optional(Type.String()),
      date: Type.Number(),
    })
  ),
});

type TelegramUpdateType = {
  update_id: number;
  message?: {
    message_id: number;
    from?: { id: number; is_bot: boolean; first_name: string; username?: string };
    chat: { id: number; type: string };
    text?: string;
    date: number;
  };
};

export const telegramRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post(
    "/webhook/telegram",
    {
      schema: { body: TelegramUpdateBody },
      // No auth — Telegram verifies via update content; we verify bot token on send
    },
    async (request: FastifyRequest<{ Body: TelegramUpdateType }>, reply) => {
      const update = request.body;

      // Ignore non-text messages
      if (!update.message?.text || !update.message.from) {
        return reply.code(200).send({ ok: true });
      }

      const { from, chat, text } = update.message;

      // Don't respond to bots
      if (from.is_bot) {
        return reply.code(200).send({ ok: true });
      }

      // Respond immediately so Telegram doesn't retry
      reply.code(200).send({ ok: true });

      // Process asynchronously
      processMessage({
        telegramUserId: from.id,
        chatId: String(chat.id),
        username: from.username ?? null,
        firstName: from.first_name,
        text,
      }).catch((err: unknown) => {
        fastify.log.error({ err }, "Failed to process Telegram message");
      });
    }
  );
};

async function processMessage(params: {
  telegramUserId: number;
  chatId: string;
  username: string | null;
  firstName: string;
  text: string;
}): Promise<void> {
  const { telegramUserId, chatId, username, firstName, text } = params;

  // ── 1. Resolve or create user ────────────────────────────────────────────────
  const userId = await resolveOrCreateUser({ telegramUserId, username, firstName });

  // ── 2. Send typing indicator ─────────────────────────────────────────────────
  await telegramAdapter.sendTyping(chatId);

  // ── 3. Run agent ─────────────────────────────────────────────────────────────
  try {
    const { stream } = await runAgent({
      userId,
      message: text,
      channel: "telegram",
      channelChatId: chatId,
    });

    // Collect full response text (no SSE for Telegram — send at end)
    let fullText = "";
    for await (const event of stream) {
      if (event.type === "text_delta") {
        const data = event.data as { delta: string };
        fullText += data.delta;
      }
      if (event.type === "done" || event.type === "error") break;
    }

    const outgoing = telegramAdapter.formatOutgoing(fullText || "I encountered an error. Please try again.");
    await telegramAdapter.sendMessage(chatId, outgoing);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unknown error";
    console.error("Agent error:", errMsg);

    await telegramAdapter.sendMessage(chatId, {
      text: "Sorry, I encountered an error. Please try again in a moment.",
    });
  }
}

async function resolveOrCreateUser(params: {
  telegramUserId: number;
  username: string | null;
  firstName: string;
}): Promise<string> {
  const { telegramUserId, username, firstName } = params;

  // Check existing mapping
  const { data: existing } = await supabase
    .from("telegram_users")
    .select("user_id")
    .eq("telegram_user_id", telegramUserId)
    .single();

  if (existing?.user_id) {
    return existing.user_id;
  }

  // Create new Supabase Auth user
  const email = `telegram_${telegramUserId}@placeholder.conek.ai`;
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { name: firstName, source: "telegram" },
  });

  if (authError || !authData.user) {
    throw new Error(`Failed to create Supabase user: ${authError?.message}`);
  }

  const userId = authData.user.id;

  // Ensure user record exists in public.users table
  await supabase.from("users").upsert(
    { id: userId, email, name: firstName, role: "member" },
    { onConflict: "id" }
  );

  // Create telegram_users mapping
  await supabase.from("telegram_users").insert({
    telegram_user_id: telegramUserId,
    user_id: userId,
    username,
    first_name: firstName,
  });

  // Upload default profiles for the auto-created agent
  // (The DB trigger already created the agent — just need to upload profile files)
  const { data: agent } = await supabase
    .from("agents")
    .select("id")
    .eq("user_id", userId)
    .eq("agent_type", "personal")
    .single();

  if (agent?.id) {
    await uploadDefaultProfiles(agent.id);
  }

  return userId;
}
