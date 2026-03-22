import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Proxy to cloud backend processing service
export async function POST(request: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const processorUrl = process.env.PROCESSOR_API_URL;
  if (!processorUrl) {
    return NextResponse.json({ error: "Processor service not configured" }, { status: 503 });
  }

  const body = await request.json() as unknown;

  const response = await fetch(`${processorUrl}/process`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": process.env.PROCESSOR_API_KEY ?? "",
    },
    body: JSON.stringify(body),
  });

  const data = await response.json() as unknown;
  return NextResponse.json(data, { status: response.status });
}
