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

/** GET /api/agent/profile?file_type=PERSONA — get profile file content */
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

  const fileType = request.nextUrl.searchParams.get("file_type");
  if (!fileType) {
    return new Response(JSON.stringify({ error: "file_type required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const serviceUrl = getServiceUrl();
  const upstream = await fetch(
    `${serviceUrl}/api/agents/me/profile/${fileType}?user_id=${user.id}`,
    { headers: getHeaders() }
  );
  const data = await upstream.json();

  return new Response(JSON.stringify(data), {
    status: upstream.status,
    headers: { "Content-Type": "application/json" },
  });
}

/** PUT /api/agent/profile — update profile file */
export async function PUT(request: NextRequest): Promise<Response> {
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

  const body = await request.json();
  const serviceUrl = getServiceUrl();

  const upstream = await fetch(
    `${serviceUrl}/api/agents/me/profile?user_id=${user.id}`,
    {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(body),
    }
  );
  const data = await upstream.json();

  return new Response(JSON.stringify(data), {
    status: upstream.status,
    headers: { "Content-Type": "application/json" },
  });
}
