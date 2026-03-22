import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Placeholder — full RAG + streaming chat implemented in Phase 2
export async function POST(request: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json() as { messages?: unknown[] };

  // TODO Phase 2: implement RAG retrieval + Claude streaming
  return NextResponse.json({
    message: "Chat endpoint — coming in Phase 2",
    received: body.messages?.length ?? 0,
  });
}
