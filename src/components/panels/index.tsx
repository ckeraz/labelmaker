"use client";

import { useEffect, useRef, useState } from "react";
import type { WorkspaceMode } from "@/domain/settings";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useQueue } from "@/state/queueStore";
import { useSettings } from "@/state/settingsStore";
import { useUi } from "@/state/uiStore";
import { AssetsPanel } from "./AssetsPanel";
import { ElementsPanel } from "./ElementsPanel";
import { HistoryPanel } from "./HistoryPanel";
import { ProductsPanel } from "./ProductsPanel";
import { TemplatesPanel } from "./TemplatesPanel";

export type PanelId = "products" | "templates" | "elements" | "assets" | "queue" | "history";

interface RailItem {
  id: PanelId;
  label: string;
  icon: IconName;
  description: string;
}

const ITEMS: Record<PanelId, RailItem> = {
  products: { id: "products", label: "Products", icon: "products", description: "Find a product to label" },
  templates: { id: "templates", label: "Templates", icon: "templates", description: "Choose or create a layout" },
  elements: { id: "elements", label: "Elements", icon: "elements", description: "Add text, barcodes and shapes" },
  assets: { id: "assets", label: "Images", icon: "assets", description: "Manage label images" },
  queue: { id: "queue", label: "Queue", icon: "queue", description: "Prepare a batch of labels" },
  history: { id: "history", label: "History", icon: "history", description: "Reprint past labels" },
};

/** Which panels each mode offers, top to bottom. The queue opens in the main area. */
export const MODE_PANELS: Record<WorkspaceMode, readonly PanelId[]> = {
  pack: ["products", "queue", "history"],
  design: ["templates", "elements", "assets", "products"],
};

/**
 * Icon rail plus the open panel. Clicking the active item collapses the
 * panel; the command palette opens a panel via a DOM CustomEvent
 * ("labelmaker:open-tab") on this root, switching mode when the panel
 * belongs to the other one.
 */
export function LeftSidebar({ onPanelOpenChange }: { onPanelOpenChange(open: boolean): void }) {
  const mode = useSettings((s) => s.settings.workspaceMode);
  const centerView = useUi((s) => s.centerView);
  const queueCount = useQueue((s) => s.rows.length);
  const [active, setActive] = useState<Record<WorkspaceMode, PanelId | null>>({
    pack: "products",
    design: "templates",
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const items = MODE_PANELS[mode].map((id) => ITEMS[id]);
  const current = centerView === "queue" ? null : active[mode];

  const open = (id: PanelId, targetMode: WorkspaceMode = mode) => {
    if (id === "queue") {
      useUi.getState().setCenterView("queue");
      return;
    }
    useUi.getState().setCenterView("label");
    setActive((a) => ({ ...a, [targetMode]: id }));
  };

  useEffect(() => onPanelOpenChange(current !== null), [current, onPanelOpenChange]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onOpenTab = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      if (typeof detail !== "string" || !(detail in ITEMS)) return;
      const id = detail as PanelId;
      const currentMode = useSettings.getState().settings.workspaceMode;
      const targetMode: WorkspaceMode = MODE_PANELS[currentMode].includes(id)
        ? currentMode
        : currentMode === "pack" ? "design" : "pack";
      if (targetMode !== currentMode) useSettings.getState().update({ workspaceMode: targetMode });
      if (id === "queue") useUi.getState().setCenterView("queue");
      else {
        useUi.getState().setCenterView("label");
        setActive((a) => ({ ...a, [targetMode]: id }));
      }
    };
    root.addEventListener("labelmaker:open-tab", onOpenTab);
    return () => root.removeEventListener("labelmaker:open-tab", onOpenTab);
  }, []);

  return (
    <div id="left-sidebar" ref={rootRef} className="library-sidebar">
      <nav aria-label="Panels" className="app-rail">
        {items.map((item) => {
          const isActive = item.id === "queue" ? centerView === "queue" : current === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              aria-expanded={item.id === "queue" ? undefined : isActive}
              title={isActive && item.id !== "queue" ? `Hide ${item.label.toLowerCase()}` : item.description}
              className={`rail-item ${isActive ? "is-active" : ""}`}
              onClick={() => {
                if (item.id !== "queue" && isActive) {
                  setActive((a) => ({ ...a, [mode]: null }));
                } else {
                  open(item.id);
                }
              }}
            >
              <Icon name={item.icon} width={20} height={20} />
              <span className="rail-label">{item.label}</span>
              {item.id === "queue" && queueCount > 0 ? <span className="rail-badge">{queueCount}</span> : null}
            </button>
          );
        })}
      </nav>
      {current ? (
        <section className="library-panel" aria-label={ITEMS[current].label}>
          <header className="library-panel-heading">
            <h2>{ITEMS[current].label}</h2>
            <button
              type="button"
              className="library-panel-close"
              title="Hide panel"
              aria-label={`Hide ${ITEMS[current].label.toLowerCase()} panel`}
              onClick={() => setActive((a) => ({ ...a, [mode]: null }))}
            >
              <Icon name="back" width={16} height={16} />
            </button>
          </header>
          <div className="sidebar-panel-content">
            {current === "products" ? <ProductsPanel /> : null}
            {current === "templates" ? <TemplatesPanel /> : null}
            {current === "elements" ? <ElementsPanel /> : null}
            {current === "assets" ? <AssetsPanel /> : null}
            {current === "history" ? <HistoryPanel /> : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
