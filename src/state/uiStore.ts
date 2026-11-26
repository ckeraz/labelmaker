import { create } from "zustand";
import { newId } from "@/domain/id";

export type ToastTone = "success" | "error" | "info";

export interface Toast {
  id: string;
  tone: ToastTone;
  title: string;
  detail?: string;
}

/** What the main area shows: the label, or the print queue at full width. */
export type CenterView = "label" | "queue";

/** App-level view state that any component or command may change. */
interface UiState {
  settingsOpen: boolean;
  shortcutsOpen: boolean;
  centerView: CenterView;
  toasts: Toast[];
  setSettingsOpen(open: boolean): void;
  setShortcutsOpen(open: boolean): void;
  setCenterView(view: CenterView): void;
  toast(toast: Omit<Toast, "id">): string;
  dismissToast(id: string): void;
}

// One at a time: each print replaces the last, so a fast scan run never
// stacks notifications over the label.
const TOAST_LIMIT = 1;

export const useUi = create<UiState>((set, get) => ({
  settingsOpen: false,
  shortcutsOpen: false,
  centerView: "label",
  toasts: [],
  setSettingsOpen(open) {
    set({ settingsOpen: open });
  },
  setShortcutsOpen(open) {
    set({ shortcutsOpen: open });
  },
  setCenterView(view) {
    set({ centerView: view });
  },
  toast(toast) {
    const id = newId("toast");
    // Newest last; older ones drop off so a fast scan run can't pile them up.
    set({ toasts: [...get().toasts, { ...toast, id }].slice(-TOAST_LIMIT) });
    return id;
  },
  dismissToast(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },
}));
