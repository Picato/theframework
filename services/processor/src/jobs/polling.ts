import { supabase } from "../lib/supabase.js";
import { processDocument } from "./document-processor.js";

const POLL_INTERVAL_MS = 5_000;
const BATCH_SIZE = 5;

let pollingHandle: ReturnType<typeof setInterval> | null = null;

/**
 * Start the background polling loop.
 * Picks up documents with status='pending' every 5 seconds and processes them.
 */
export function startPolling(logger?: { info: (msg: string) => void; error: (msg: string, err?: unknown) => void }): void {
  if (pollingHandle) return; // already running

  const log = logger ?? {
    info: (msg: string) => console.log(`[polling] ${msg}`),
    error: (msg: string, err?: unknown) => console.error(`[polling] ${msg}`, err),
  };

  log.info("Starting document polling loop");

  pollingHandle = setInterval(async () => {
    await pollPendingDocuments(log);
  }, POLL_INTERVAL_MS);

  // Run immediately on start
  void pollPendingDocuments(log);
}

export function stopPolling(): void {
  if (pollingHandle) {
    clearInterval(pollingHandle);
    pollingHandle = null;
  }
}

async function pollPendingDocuments(log: {
  info: (msg: string) => void;
  error: (msg: string, err?: unknown) => void;
}): Promise<void> {
  const { data: docs, error } = await supabase
    .from("documents")
    .select("id, filename")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(BATCH_SIZE);

  if (error) {
    log.error("Failed to query pending documents", error);
    return;
  }

  if (!docs || docs.length === 0) return;

  log.info(`Found ${docs.length} pending document(s)`);

  // Process each document independently — one failure does not block others
  await Promise.allSettled(
    docs.map(async (doc: { id: string; filename: string }) => {
      try {
        log.info(`Processing document ${doc.id} (${doc.filename})`);
        await processDocument(doc.id);
        log.info(`Completed document ${doc.id}`);
      } catch (err) {
        log.error(`Failed to process document ${doc.id}`, err);
      }
    })
  );
}
