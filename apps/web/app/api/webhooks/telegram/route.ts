import { NextRequest, NextResponse } from "next/server";

// Placeholder — Telegram webhook handler implemented in Phase 4
export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = await request.json() as unknown;

  // TODO Phase 4: parse Telegram update, route to agent/RAG, respond
  console.log("[Telegram webhook] Received update:", JSON.stringify(body));

  return NextResponse.json({ ok: true });
}
