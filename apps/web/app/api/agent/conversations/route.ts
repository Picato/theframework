import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function getHeaders(): Record<string, string> {
  const agentApiKey = process.env.AGENT_API_KEY ?? "";
  return {
    "Content-Type": "application/json",
    "x-api-key": agentApiKey,
  };
}

function getServiceUrl(): string {
  return process.env.AGENT_SERVICE_URL ?? "";
}

/**
 * GET /api/agent/conversations?conversation_id=optional
 * Returns list of conversations or a specific conversation with messages.
 */
export async function GET(request: NextRequest): Promise<Response> {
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

  const serviceUrl = getServiceUrl();
  if (!serviceUrl) {
    return new Response(JSON.stringify({ error: "Agent service not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  const conversationId = new URL(request.url).searchParams.get("conversation_id");
  const endpoint = conversationId
    ? `${serviceUrl}/api/conversations/${conversationId}?user_id=${user.id}`
    : `${serviceUrl}/api/conversations?user_id=${user.id}`;

  const upstream = await fetch(endpoint, { headers: getHeaders() });
  const data = await upstream.json();

  return new Response(JSON.stringify(data), {
    status: upstream.status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * DELETE /api/agent/conversations?conversation_id=xxx
 * Archives a conversation.
 */
export async function DELETE(request: NextRequest): Promise<Response> {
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

  const serviceUrl = getServiceUrl();
  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get("conversation_id");

  if (!conversationId) {
    return new Response(JSON.stringify({ error: "conversation_id required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const upstream = await fetch(
    `${serviceUrl}/api/conversations/${conversationId}?user_id=${user.id}`,
    { method: "DELETE", headers: getHeaders() }
  );
  const data = await upstream.json();

  return new Response(JSON.stringify(data), {
    status: upstream.status,
    headers: { "Content-Type": "application/json" },
  });
}
