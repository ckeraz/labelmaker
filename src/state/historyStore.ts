import { create } from "zustand";
import { pushHistory, type PrintHistoryEntry, type PrintOutput } from "@/domain/history";
import { newId } from "@/domain/id";
import type { PreparedLabel } from "@/print";
import type { StorageProvider } from "@/storage";

/**
 * What has been printed or exported, newest first. Entries keep the whole
 * job so a reprint is exact. Persisted; capped at PRINT_HISTORY_CAP.
 */
interface HistoryState {
  entries: PrintHistoryEntry[];
  ready: boolean;

  bootstrap(storage: StorageProvider): Promise<void>;
  record(labels: readonly PreparedLabel[], output: PrintOutput): void;
  remove(id: string): void;
  clear(): void;
}

let storageRef: StorageProvider | null = null;

export const useHistory = create<HistoryState>((set, get) => ({
  entries: [],
  ready: false,

  async bootstrap(storage) {
    storageRef = storage;
    set({ entries: await storage.getPrintHistory(), ready: true });
  },

  record(labels, output) {
    const at = Date.now();
    const fresh = labels.map<PrintHistoryEntry>((label) => ({
      id: newId("h"),
      at,
      output,
      templateName: label.template.name,
      job: label.job,
    }));
    const entries = pushHistory(get().entries, fresh);
    set({ entries });
    void storageRef?.savePrintHistory(entries);
  },

  remove(id) {
    const entries = get().entries.filter((e) => e.id !== id);
    set({ entries });
    void storageRef?.savePrintHistory(entries);
  },

  clear() {
    set({ entries: [] });
    void storageRef?.savePrintHistory([]);
  },
}));
