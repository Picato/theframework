import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * DELETE /api/documents/:id
 *
 * Deletes a document and all related data:
 *   - document_chunks   (cascade from documents FK)
 *   - document_knowledges (cascade from documents FK)
 *   - Supabase Storage file
 *   - documents row
 *
 * Auth:  user session via cookie
 * Guard: user must be the uploader (uploaded_by = auth.uid())
 */
export async function DELETE(
  _request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse> {
  const { id: documentId } = await params;

  // ── 1. Verify auth via user session ────────────────────────────────────────
  const userClient = await createClient();
  const { data: { user } } = await userClient.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── 2. Verify ownership — user must be the uploader ────────────────────────
  const { data: doc, error: fetchErr } = await userClient
    .from("documents")
    .select("id, file_path, uploaded_by")
    .eq("id", documentId)
    .single<{ id: string; file_path: string | null; uploaded_by: string }>();

  if (fetchErr || !doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  if (doc.uploaded_by !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // ── 3. Use admin client for reliable deletion (bypasses RLS) ───────────────
  const adminClient = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  // Delete storage file (best-effort — don't fail if file missing)
  if (doc.file_path) {
    await adminClient.storage.from("documents").remove([doc.file_path]);
  }

  // Delete document row — cascades to document_chunks and document_knowledges
  const { error: deleteErr } = await adminClient
    .from("documents")
    .delete()
    .eq("id", documentId);

  if (deleteErr) {
    console.error("[DELETE /api/documents]", deleteErr);
    return NextResponse.json(
      { error: "Failed to delete document", detail: deleteErr.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true });
}
