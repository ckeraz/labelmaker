"use client";

import { useCallback, useEffect, useState } from "react";
import { AppStartup } from "./AppStartup";
import { useEditor } from "@/state/editorStore";
import { useJob } from "@/state/jobStore";
import { usePrint } from "@/state/printStore";
import { useSettings } from "@/state/settingsStore";
import { useUi } from "@/state/uiStore";
import { LabelCanvas } from "@/components/editor/LabelCanvas";
import { Inspector } from "@/components/inspector";
import { LeftSidebar } from "@/components/panels";
import { QueueView } from "@/components/panels/QueuePanel";
import { PrintPreviewDialog } from "@/components/print";
import { CommandPalette } from "@/components/palette";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { TopBar } from "./TopBar";
import { PackPanel } from "./JobPanel";
import { StatusBar } from "./StatusBar";
import { Toaster } from "./Toaster";
import { printCurrentLabel } from "./printAction";

const NUDGE_MM = 0.5;
const NUDGE_LARGE_MM = 5;

const isTypingTarget = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return (
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    el.isContentEditable
  );
};

/**
 * Application shell. Two modes share the header (scan box, template, print):
 * - Pack: products/queue/history rail, the label exactly as it prints, and a
 *   large quantity + print panel.
 * - Design: templates/elements/images rail, the editable canvas with rulers,
 *   and the inspector.
 * Owns the global keyboard layer; design shortcuts only act in Design mode.
 */
export default function Workspace() {
  return <AppStartup><ReadyWorkspace /></AppStartup>;
}

function ReadyWorkspace() {
  const mode = useSettings((s) => s.settings.workspaceMode);
  const centerView = useUi((s) => s.centerView);
  const [panelOpen, setPanelOpen] = useState(true);
  const onPanelOpenChange = useCallback((open: boolean) => setPanelOpen(open), []);

  // Leaving Design mode drops any selection so nothing is edited invisibly.
  useEffect(() => {
    if (mode === "pack") {
      useEditor.getState().setSelection([]);
      useEditor.getState().setEditingText(null);
    }
  }, [mode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const typing = isTypingTarget(e.target);
      const designing = useSettings.getState().settings.workspaceMode === "design";

      if (mod && e.key.toLowerCase() === "k") {
        // The command palette owns this chord (its own window listener).
        e.preventDefault();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        usePrint.getState().setPreviewOpen(true);
        return;
      }
      if (mod && !e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        void printCurrentLabel();
        return;
      }
      if (typing) return;

      if (e.key === "?" && !mod && !e.altKey) {
        e.preventDefault();
        useUi.getState().setShortcutsOpen(true);
        return;
      }

      const editor = useEditor.getState();

      if (e.key === "Escape") {
        if (editor.selection.length > 0) {
          editor.setSelection([]);
        } else if (useUi.getState().centerView === "queue") {
          useUi.getState().setCenterView("label");
        } else if (useJob.getState().product) {
          useJob.getState().newLabel();
          document.getElementById("sku-input")?.focus();
        }
        return;
      }

      // Everything below edits the template: Design mode only.
      if (!designing) return;

      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) editor.redo();
        else editor.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        editor.redo();
        return;
      }
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        editor.duplicateSelection();
        return;
      }
      if (mod && e.key.toLowerCase() === "c") {
        if (editor.selection.length > 0) {
          e.preventDefault();
          editor.copySelection();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === "x") {
        if (editor.selection.length > 0) {
          e.preventDefault();
          editor.copySelection();
          editor.removeElements(editor.selection);
        }
        return;
      }
      if (mod && e.key.toLowerCase() === "v") {
        if (editor.clipboard.length > 0) {
          e.preventDefault();
          editor.pasteClipboard();
        }
        return;
      }

      switch (e.key) {
        case "Delete":
        case "Backspace": {
          if (editor.selection.length > 0) {
            e.preventDefault();
            editor.removeElements(editor.selection);
          }
          break;
        }
        case "ArrowLeft":
        case "ArrowRight":
        case "ArrowUp":
        case "ArrowDown": {
          if (editor.selection.length === 0) return;
          e.preventDefault();
          const step = e.shiftKey ? NUDGE_LARGE_MM : NUDGE_MM;
          const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
          const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
          editor.moveSelectionBy(dx, dy, { coalesceKey: "nudge" });
          break;
        }
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="app-shell" data-mode={mode}>
      <TopBar />
      <div className="workspace-body" data-panel={panelOpen ? "open" : "closed"}>
        <LeftSidebar onPanelOpenChange={onPanelOpenChange} />
        <main className="canvas-column">
          {centerView === "queue" ? (
            <QueueView />
          ) : (
            <>
              <CanvasStrip />
              <LabelCanvas key={mode} variant={mode} />
            </>
          )}
        </main>
        <aside
          className="details-sidebar"
          aria-label={mode === "pack" ? "Quantity and printing" : "Design properties"}
        >
          <div className="details-view">{mode === "pack" ? <PackPanel /> : <Inspector />}</div>
        </aside>
      </div>
      <StatusBar />
      <PrintPreviewDialog />
      <CommandPalette />
      <SettingsDialog />
      <ShortcutsDialog />
      <Toaster />
    </div>
  );
}

/** One slim line above the canvas: what data the preview shows, plus a hint. */
function CanvasStrip() {
  const mode = useSettings((s) => s.settings.workspaceMode);
  const selection = useEditor((s) => s.selection);
  const product = useJob((s) => s.product);
  const hint =
    mode === "pack"
      ? "Exactly as it prints · double-click QTY to change it · ? for shortcuts"
      : selection.length > 0
        ? `${selection.length} item${selection.length === 1 ? "" : "s"} selected · Esc to deselect`
        : "Click an item to edit it · double-click text to change it · drag elements in from the left";
  return (
    <div className="canvas-strip">
      <span className={`canvas-strip-source ${product ? "is-live" : ""}`}>
        <span aria-hidden="true" className="canvas-strip-dot" />
        {product ? (
          <>Previewing <strong>{product.sku}</strong></>
        ) : (
          "Previewing sample data — scan a product to see real values"
        )}
      </span>
      <span className="canvas-strip-hint">{hint}</span>
    </div>
  );
}
