import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface TriggerBody {
  document_id: string;
}

/**
 * POST /api/process/trigger
 * Proxy to the cloud backend to trigger document processing immediately.
 * Falls back gracefully if the backend is unavailable — the polling job
 * will pick up the document automatically within 5 seconds.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json() as TriggerBody;
  const { document_id } = body;

  if (!document_id) {
    return NextResponse.json({ error: "document_id is required" }, { status: 400 });
  }

  const processorUrl = process.env.PROCESSOR_API_URL;
  if (!processorUrl) {
    // No backend configured — polling job handles it
    return NextResponse.json({ status: "queued", message: "Processor not configured; polling will handle it" });
  }

  try {
    const response = await fetch(`${processorUrl}/api/v1/process/document`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": process.env.PROCESSOR_API_KEY ?? "",
      },
      body: JSON.stringify({ document_id }),
      signal: AbortSignal.timeout(5000), // 5s timeout — don't block the upload UX
    });

    const data = await response.json() as unknown;
    return NextResponse.json(data, { status: response.status });
  } catch {
    // Backend unavailable — that's OK, the polling job will pick it up
    return NextResponse.json({ status: "queued", message: "Backend unavailable; polling job will process soon" });
  }
}
