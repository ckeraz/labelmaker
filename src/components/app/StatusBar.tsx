"use client";

import { useEditor } from "@/state/editorStore";
import { usePrint } from "@/state/printStore";
import { useSettings } from "@/state/settingsStore";
import { IconButton } from "@/components/ui/controls";
import { Icon } from "@/components/ui/Icon";
import { disableAutoFit, fitToScreen } from "@/components/editor/viewport";

const SAVE_LABELS: Record<string, string> = {
  idle: "",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  saved: "Saved",
};

/** Human label for the last print/export result. */
const resultLabel = (result: { ok: boolean; detail?: string }): string => {
  if (!result.ok) return result.detail ?? "Print failed";
  return result.detail && result.detail.endsWith(".pdf")
    ? `Exported ${result.detail}`
    : "Printed";
};

/** Lower status area: zoom, label dimensions, selection, save state, output. */
export function StatusBar() {
  const draft = useEditor((s) => s.draft);
  const zoom = useEditor((s) => s.zoom);
  const selection = useEditor((s) => s.selection);
  const saveStatus = useEditor((s) => s.saveStatus);
  const lastResult = usePrint((s) => s.lastResult);
  const designing = useSettings((s) => s.settings.workspaceMode === "design");

  const selected = draft?.elements.filter((el) => selection.includes(el.id)) ?? [];
  const first = selected[0];

  return (
    <footer className="flex h-9 shrink-0 items-center gap-4 border-t border-[var(--color-edge)] bg-[var(--color-panel)] px-3 text-[12px] text-[var(--color-ink-dim)]">
      {first ? (
        <span className="whitespace-nowrap font-mono max-md:hidden">
          x {first.xMm.toFixed(1)} y {first.yMm.toFixed(1)} · w {first.widthMm.toFixed(1)} h{" "}
          {first.heightMm.toFixed(1)} mm
          {selected.length > 1 ? ` (+${selected.length - 1})` : ""}
        </span>
      ) : null}
      {designing && saveStatus !== "idle" ? (
        <span
          role="status"
          className={`ml-auto inline-flex items-center gap-1.5 whitespace-nowrap font-medium ${
            saveStatus === "saved"
              ? "text-[var(--color-success)]"
              : saveStatus === "unsaved"
                ? "text-[var(--color-warning)]"
                : ""
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${
              saveStatus === "saved"
                ? "bg-[var(--color-success)]"
                : saveStatus === "unsaved"
                  ? "bg-[var(--color-warning)]"
                  : "bg-[var(--color-ink-faint)]"
            }`}
          />
          {SAVE_LABELS[saveStatus]}
        </span>
      ) : (
        <span className="ml-auto" />
      )}
      {lastResult ? (
        <span className={lastResult.ok ? "text-[var(--color-success)]" : "text-[var(--color-danger)]"}>
          {resultLabel(lastResult)}
        </span>
      ) : null}
      {designing ? <div className="flex items-center gap-0.5" aria-label="Zoom">
        <IconButton
          label="Zoom out"
          className="h-7 w-7"
          onClick={() => {
            disableAutoFit();
            useEditor.getState().setZoom(zoom / 1.2);
          }}
        >
          <Icon name="zoomOut" width={16} height={16} />
        </IconButton>
        <button
          type="button"
          title="Reset zoom to 100%"
          onClick={() => {
            disableAutoFit();
            useEditor.getState().setZoom(1);
          }}
          className="h-7 w-12 rounded px-1 text-center tabular-nums hover:bg-[var(--color-panel-3)] hover:text-[var(--color-ink)]"
        >
          {Math.round(zoom * 100)}%
        </button>
        <IconButton
          label="Zoom in"
          className="h-7 w-7"
          onClick={() => {
            disableAutoFit();
            useEditor.getState().setZoom(zoom * 1.2);
          }}
        >
          <Icon name="zoomIn" width={16} height={16} />
        </IconButton>
        <button
          type="button"
          title="Fit the label to the window"
          onClick={() => fitToScreen()}
          className="ml-1 inline-flex h-7 items-center gap-1 rounded px-2 font-medium hover:bg-[var(--color-panel-3)] hover:text-[var(--color-ink)]"
        >
          <Icon name="fit" width={15} height={15} />
          Fit
        </button>
      </div> : null}
    </footer>
  );
}
