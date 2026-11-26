export type { StorageProvider, StoredAsset } from "./provider";
export { productKey, pushRecentSku, RECENTS_CAP } from "./provider";
export { MemoryStorageProvider } from "./memory";
export {
  decodeLastTemplateId,
  decodeRecents,
  decodeSettings,
  IndexedDbStorageProvider,
} from "./indexedDb";
export {
  BACKUP_FORMAT,
  backupFileName,
  createBackup,
  parseBackup,
  restoreBackup,
} from "./backup";
export type { BackupFile, RestoreReport } from "./backup";
