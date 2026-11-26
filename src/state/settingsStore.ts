import { create } from "zustand";
import {
  defaultSettings,
  type AfterPrintBehaviour,
  type AppSettings,
} from "@/domain/settings";
import type { StorageProvider } from "@/storage";

interface SettingsState {
  settings: AppSettings;
  ready: boolean;
  bootstrap(storage: StorageProvider): Promise<void>;
  update(patch: Partial<AppSettings>): void;
  setAfterPrint(behaviour: AfterPrintBehaviour): void;
}

let storageRef: StorageProvider | null = null;

export const useSettings = create<SettingsState>((set, get) => ({
  settings: defaultSettings(),
  ready: false,
  async bootstrap(storage) {
    storageRef = storage;
    const stored = await storage.getSettings();
    set({ settings: stored ?? defaultSettings(), ready: true });
  },
  update(patch) {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    void storageRef?.saveSettings(settings);
  },
  setAfterPrint(behaviour) {
    get().update({ afterPrint: behaviour });
  },
}));

export const selectAfterPrintBehaviour = (s: SettingsState) => s.settings.afterPrint;
