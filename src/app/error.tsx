"use client";

import { useEffect, useState } from "react";
import { backupFileName, createBackup } from "@/storage";
import { getStorage } from "@/state/bootstrap";

/**
 * Crash screen for the workspace. Saved data is untouched by a render error,
 * so the two useful actions are: reload, and download a backup first if the
 * crash keeps happening.
 */
export default function WorkspaceError({
  error,
  retry,
  reset,
}: {
  error: Error & { digest?: string };
  retry?: () => void;
  reset?: () => void;
}) {
  const [backupState, setBackupState] = useState<"idle" | "working" | "done" | "failed">("idle");

  useEffect(() => {
    console.error(error);
  }, [error]);

  const downloadBackup = async () => {
    setBackupState("working");
    try {
      const backup = await createBackup(getStorage());
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(backup)], { type: "application/json" }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = backupFileName(backup.exportedAt);
      anchor.click();
      URL.revokeObjectURL(url);
      setBackupState("done");
    } catch {
      setBackupState("failed");
    }
  };

  return (
    <main className="flex h-screen items-center justify-center bg-[var(--color-app-bg)] p-6">
      <div role="alert" className="w-full max-w-md space-y-4 rounded-xl border border-[var(--color-edge)] bg-[var(--color-panel)] p-8">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-danger)]/12 text-xl font-bold text-[var(--color-danger)]">!</div>
        <div>
          <h1 className="text-lg font-semibold text-[var(--color-ink)]">Labelmaker hit a problem</h1>
          <p className="mt-1 text-sm text-[var(--color-ink-dim)]">
            Your products, templates and settings are saved on this computer and are not affected.
            Reloading usually fixes it.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => (retry ?? reset ?? (() => window.location.reload()))()}
            className="h-9 rounded-lg bg-[var(--color-accent)] px-3.5 text-[13px] font-semibold text-white hover:bg-[var(--color-accent-strong)]"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-9 rounded-lg border border-[var(--color-edge-strong)] bg-white px-3.5 text-[13px] font-semibold text-[var(--color-ink)] hover:border-[var(--color-accent)]"
          >
            Reload the app
          </button>
          <button
            type="button"
            disabled={backupState === "working"}
            onClick={() => void downloadBackup()}
            className="h-9 rounded-lg px-3.5 text-[13px] font-semibold text-[var(--color-ink-dim)] hover:bg-[var(--color-panel-3)] hover:text-[var(--color-ink)] disabled:opacity-50"
          >
            {backupState === "working" ? "Preparing backup…" : "Download a backup"}
          </button>
        </div>
        {backupState === "done" ? (
          <p className="text-xs text-[var(--color-success)]">Backup downloaded. You can restore it from Settings → Data.</p>
        ) : backupState === "failed" ? (
          <p className="text-xs text-[var(--color-danger)]">The backup could not be created. Try reloading first.</p>
        ) : null}
        <details className="text-xs text-[var(--color-ink-faint)]">
          <summary className="cursor-pointer">Technical details</summary>
          <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded bg-[var(--color-panel-2)] p-2 font-mono text-[11px]">
            {error.message}
            {error.digest ? `\n(digest ${error.digest})` : ""}
          </pre>
        </details>
      </div>
    </main>
  );
}
