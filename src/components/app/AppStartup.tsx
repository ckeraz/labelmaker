"use client";

import { useEffect, useState, type ReactNode } from "react";
import { bootstrapApp } from "@/state/bootstrap";
import { listenForExternalBatches } from "@/state/externalBatch";
import { Button, Spinner } from "@/components/ui/controls";

/** Keep controls and keyboard shortcuts unavailable until their data is ready. */
export function AppStartup({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void bootstrapApp().then(
      () => { if (active) setStatus("ready"); },
      () => { if (active) setStatus("error"); },
    );
    return () => { active = false; };
  }, [attempt]);

  // Batches sent from Cin7 (#batch=...) need the catalogue, so wait for ready.
  useEffect(() => {
    if (status !== "ready") return;
    return listenForExternalBatches();
  }, [status]);

  if (status === "ready") return children;

  return (
    <main className="flex h-screen items-center justify-center bg-[var(--color-app-bg)]">
      <div className="w-full max-w-sm space-y-4 rounded-xl border border-[var(--color-edge)] bg-[var(--color-panel)] p-8 text-center">
        <h1 className="text-lg font-semibold">Labelmaker</h1>
        {status === "loading" ? (
          <div role="status" aria-live="polite" aria-busy="true" className="space-y-2">
            <Spinner className="h-5 w-5" />
            <p className="text-sm">Loading your workspace…</p>
            <p className="text-xs text-[var(--color-ink-dim)]">Preparing your product catalogue, templates and settings.</p>
          </div>
        ) : (
          <div role="alert" className="space-y-3">
            <p className="text-sm">Your workspace couldn’t be loaded.</p>
            <p className="text-xs text-[var(--color-ink-dim)]">Please try again to load your saved data.</p>
            <Button variant="primary" onClick={() => {
              setStatus("loading");
              setAttempt((value) => value + 1);
            }}>Try again</Button>
          </div>
        )}
      </div>
    </main>
  );
}
