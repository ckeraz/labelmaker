import { IndexedDbStorageProvider, MemoryStorageProvider, type StorageProvider } from "@/storage";
import { useCatalogue } from "./catalogueStore";
import { useHistory } from "./historyStore";
import { useSettings } from "./settingsStore";
import { useTemplateStore } from "./templateStore";
import { startAutosave } from "./autosave";

/** Storage abstraction: IndexedDB normally, memory when unavailable (tests). */
export function createStorageProvider(): StorageProvider {
  if (typeof indexedDB === "undefined") return new MemoryStorageProvider();
  return new IndexedDbStorageProvider();
}

let bootstrapPromise: Promise<void> | null = null;
let storageRef: StorageProvider | null = null;

/** The provider the app booted with (backup/restore needs the same one). */
export function getStorage(): StorageProvider {
  return (storageRef ??= createStorageProvider());
}

/** Share initialization across mounts, including React Strict Mode replays. */
export function bootstrapApp(): Promise<void> {
  bootstrapPromise ??= loadApp().catch((error: unknown) => {
    bootstrapPromise = null;
    throw error;
  });
  return bootstrapPromise;
}

/**
 * Ask the browser not to evict this origin's storage under disk pressure.
 * Best effort: Chrome grants it silently for installed/engaged sites, Firefox
 * may prompt. Resolves to whether storage is now persistent.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
    if (!storage?.persist) return false;
    if (await storage.persisted()) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}

async function loadApp(): Promise<void> {
  const storage = getStorage();
  await useSettings.getState().bootstrap(storage);
  await useCatalogue.getState().bootstrap(storage);
  await useTemplateStore.getState().bootstrap(storage);
  await useHistory.getState().bootstrap(storage);
  startAutosave();
  void requestPersistentStorage();
}
