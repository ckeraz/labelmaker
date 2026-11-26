"use client";

import { useEffect } from "react";
import { Icon } from "@/components/ui/Icon";
import { playCue } from "@/components/ui/sound";
import { usePrint } from "@/state/printStore";
import { useUi, type Toast } from "@/state/uiStore";

const AUTO_DISMISS_MS: Record<Toast["tone"], number> = {
  success: 3500,
  info: 3000,
  error: 8000,
};

/**
 * Bottom-centre notifications. Every print/export announces itself here
 * (and with a sound, if enabled), so a packer looking at the box still knows
 * the label went out.
 */
export function Toaster() {
  const toasts = useUi((s) => s.toasts);

  // Turn each print run into a toast + cue.
  useEffect(
    () =>
      usePrint.subscribe((state, prev) => {
        const run = state.lastRun;
        if (!run || run === prev.lastRun) return;
        const pdf = run.output === "pdf";
        if (run.ok) {
          playCue("printed");
          useUi.getState().toast({
            tone: "success",
            title: pdf ? "PDF exported" : "Sent to printer",
            detail: run.detail && run.detail.startsWith("Printed as") ? `${run.summary} · ${run.detail}` : run.summary,
          });
        } else {
          playCue("print-error");
          useUi.getState().toast({
            tone: "error",
            title: pdf ? "PDF export failed" : "Print failed",
            detail: run.detail ?? run.summary,
          });
        }
      }),
    [],
  );

  return (
    <div className="toaster" aria-live="polite" aria-relevant="additions">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  );
}

function ToastItem({ toast }: { toast: Toast }) {
  useEffect(() => {
    const timer = window.setTimeout(
      () => useUi.getState().dismissToast(toast.id),
      AUTO_DISMISS_MS[toast.tone],
    );
    return () => window.clearTimeout(timer);
  }, [toast.id, toast.tone]);

  return (
    <div role={toast.tone === "error" ? "alert" : "status"} className={`toast is-${toast.tone}`}>
      <span className="toast-icon" aria-hidden="true">
        <Icon name={toast.tone === "error" ? "close" : toast.tone === "success" ? "check" : "queue"} width={16} height={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="toast-title">{toast.title}</span>
        {toast.detail ? <span className="toast-detail">{toast.detail}</span> : null}
      </span>
      <button
        type="button"
        aria-label="Dismiss"
        className="toast-close"
        onClick={() => useUi.getState().dismissToast(toast.id)}
      >
        <Icon name="close" width={14} height={14} />
      </button>
    </div>
  );
}
