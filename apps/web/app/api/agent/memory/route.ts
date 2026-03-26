import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function getHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-api-key": process.env.AGENT_API_KEY ?? "",
  };
}

function getServiceUrl(): string {
  return process.env.AGENT_SERVICE_URL ?? "";
}

/** GET /api/agent/memory — list memory entries */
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

  const limit = request.nextUrl.searchParams.get("limit") ?? "20";
  const offset = request.nextUrl.searchParams.get("offset") ?? "0";
  const serviceUrl = getServiceUrl();

  const upstream = await fetch(
    `${serviceUrl}/api/memory?user_id=${user.id}&limit=${limit}&offset=${offset}`,
    { headers: getHeaders() }
  );
  const data = await upstream.json();

  return new Response(JSON.stringify(data), {
    status: upstream.status,
    headers: { "Content-Type": "application/json" },
  });
}

/** DELETE /api/agent/memory?memory_id=xxx — delete a memory entry */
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

  const memoryId = request.nextUrl.searchParams.get("memory_id");
  if (!memoryId) {
    return new Response(JSON.stringify({ error: "memory_id required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const serviceUrl = getServiceUrl();
  const upstream = await fetch(
    `${serviceUrl}/api/memory/${memoryId}?user_id=${user.id}`,
    { method: "DELETE", headers: getHeaders() }
  );
  const data = await upstream.json();

  return new Response(JSON.stringify(data), {
    status: upstream.status,
    headers: { "Content-Type": "application/json" },
  });
}
