import { useCatalogue } from "./catalogueStore";
import { useQueue } from "./queueStore";
import { useTemplateStore } from "./templateStore";
import { useUi } from "./uiStore";

/**
 * Batch hand-off from other pages (e.g. the Cin7 Tampermonkey script):
 * `http://localhost:3000/#batch=<encodeURIComponent(JSON)>` where the JSON is
 * the normal batch print-job format `[{ sku, quantity?, copies? }]`.
 *
 * The fragment never reaches a server. It is removed from the address bar
 * before importing so a reload can't import the same order twice.
 */
const PREFIX = "#batch=";

/** Read and clear a pending batch from the URL fragment (null when none). */
export function takeBatchFromHash(): string | null {
  const { hash, pathname, search } = window.location;
  if (!hash.startsWith(PREFIX)) return null;
  history.replaceState(null, "", pathname + search);
  try {
    return decodeURIComponent(hash.slice(PREFIX.length));
  } catch {
    return "";
  }
}

/** Replace the queue with the batch and show it. */
export async function importExternalBatch(text: string): Promise<void> {
  const ui = useUi.getState();
  if (text.trim() === "") {
    ui.toast({ tone: "error", title: "Couldn't read the labels sent from Cin7" });
    return;
  }
  const queue = useQueue.getState();
  queue.clear();
  const report = await queue.importBatch(
    text,
    "json",
    useCatalogue.getState().source,
    useTemplateStore.getState().activeId ?? "",
  );
  ui.setCenterView("queue");
  const total = useQueue.getState().totalLabels();
  const skipped = report.issues.map((i) => i.message).join("; ");
  ui.toast({
    tone: report.issues.length > 0 ? (report.added > 0 ? "info" : "error") : "success",
    title: `Queued ${report.added} line${report.added === 1 ? "" : "s"} (${total} label${total === 1 ? "" : "s"}) from Cin7`,
    ...(skipped ? { detail: `Skipped: ${skipped}` } : {}),
  });
}

/** Import any batch in the URL now and whenever the fragment changes. */
export function listenForExternalBatches(): () => void {
  const check = () => {
    const text = takeBatchFromHash();
    if (text !== null) void importExternalBatch(text);
  };
  check();
  window.addEventListener("hashchange", check);
  return () => window.removeEventListener("hashchange", check);
}
