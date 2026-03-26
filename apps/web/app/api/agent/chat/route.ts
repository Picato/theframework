import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/agent/chat
 * Proxy to agent service — adds API key auth, forwards Supabase user ID.
 * Passes through the SSE stream directly.
 */
export async function POST(request: NextRequest): Promise<Response> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const agentServiceUrl = process.env.AGENT_SERVICE_URL;
  const agentApiKey = process.env.AGENT_API_KEY;

  if (!agentServiceUrl || !agentApiKey) {
    return new Response(JSON.stringify({ error: "Agent service not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  const body = (await request.json()) as {
    message: string;
    conversation_id?: string;
  };

  const upstream = await fetch(`${agentServiceUrl}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": agentApiKey,
    },
    body: JSON.stringify({
      ...body,
      user_id: user.id,
      channel: "web",
    }),
  });

  if (!upstream.ok) {
    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Pass through SSE stream + conversation ID header
  const conversationId = upstream.headers.get("x-conversation-id");

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      ...(conversationId ? { "x-conversation-id": conversationId } : {}),
    },
  });
}
