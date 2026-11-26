import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Product } from "@/domain/product";
import type { LabelTemplate } from "@/domain/template";
import { appSettingsSchema, defaultSettings, type AppSettings } from "@/domain/settings";
import type { PrintHistoryEntry, TemplateVersion } from "@/domain/history";
import {
  productKey,
  pushRecentSku,
  RECENTS_CAP,
  type StorageProvider,
  type StoredAsset,
} from "./provider";

const DB_NAME = "labelmaker";
const DB_VERSION = 1;
const SETTINGS_KEY = "app";

/** Object stores: `products`, `templates`, `settings`, `assets`, `meta`. */
interface LabelMakerDb extends DBSchema {
  products: { key: string; value: Product };
  templates: { key: string; value: LabelTemplate };
  settings: { key: string; value: AppSettings };
  assets: { key: string; value: StoredAsset };
  meta: { key: string; value: unknown };
}

/* ------------------------------------------------------------------ */
/* Pure record mapping                                                 */
/* ------------------------------------------------------------------ */
// Kept separate from IndexedDB I/O so it is unit-testable without a real
// IndexedDB implementation (jsdom provides none).

export function decodeSettings(raw: unknown): AppSettings {
  const parsed = appSettingsSchema.safeParse(raw);
  return parsed.success ? parsed.data : defaultSettings();
}

export function decodeRecents(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is string => typeof s === "string").slice(0, RECENTS_CAP);
}

export function decodeLastTemplateId(raw: unknown): string | null {
  return typeof raw === "string" ? raw : null;
}

/** Lenient array decode for meta records written by this app (shape trusted). */
function decodeArray<T>(raw: unknown): T[] {
  return Array.isArray(raw) ? (raw as T[]) : [];
}

const versionsKey = (templateId: string) => `templateVersions:${templateId}`;

/* ------------------------------------------------------------------ */
/* IndexedDB-backed provider                                           */
/* ------------------------------------------------------------------ */

function openLabelMakerDb(): Promise<IDBPDatabase<LabelMakerDb>> {
  const g = globalThis as { indexedDB?: IDBFactory };
  if (!g.indexedDB) {
    return Promise.reject(new Error("IndexedDB is not available in this environment"));
  }
  return openDB<LabelMakerDb>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("products")) db.createObjectStore("products");
      if (!db.objectStoreNames.contains("templates"))
        db.createObjectStore("templates", { keyPath: "id" });
      if (!db.objectStoreNames.contains("settings")) db.createObjectStore("settings");
      if (!db.objectStoreNames.contains("assets"))
        db.createObjectStore("assets", { keyPath: "id" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
    },
  });
}

/**
 * `StorageProvider` backed by IndexedDB. The constructor is inert — the
 * database opens on first use, and a missing `indexedDB` surfaces a clear
 * error only then.
 */
export class IndexedDbStorageProvider implements StorageProvider {
  private dbp: Promise<IDBPDatabase<LabelMakerDb>> | null = null;

  private db(): Promise<IDBPDatabase<LabelMakerDb>> {
    return (this.dbp ??= openLabelMakerDb());
  }

  async getProducts(): Promise<Product[]> {
    return (await (await this.db()).getAll("products"));
  }

  async getProduct(sku: string): Promise<Product | null> {
    return (await (await this.db()).get("products", productKey(sku))) ?? null;
  }

  async replaceProducts(products: Product[]): Promise<void> {
    const tx = (await this.db()).transaction("products", "readwrite");
    await tx.store.clear();
    for (const p of products) await tx.store.put(p, productKey(p.sku));
    await tx.done;
  }

  async upsertProduct(product: Product): Promise<void> {
    await (await this.db()).put("products", product, productKey(product.sku));
  }

  async removeProduct(sku: string): Promise<void> {
    await (await this.db()).delete("products", productKey(sku));
  }

  async getTemplates(): Promise<LabelTemplate[]> {
    return (await (await this.db()).getAll("templates"));
  }

  async saveTemplate(template: LabelTemplate): Promise<void> {
    await (await this.db()).put("templates", template);
  }

  async removeTemplate(id: string): Promise<void> {
    await (await this.db()).delete("templates", id);
  }

  async getSettings(): Promise<AppSettings> {
    return decodeSettings(await (await this.db()).get("settings", SETTINGS_KEY));
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    await (await this.db()).put("settings", settings, SETTINGS_KEY);
  }

  async getAsset(id: string): Promise<StoredAsset | null> {
    return (await (await this.db()).get("assets", id)) ?? null;
  }

  async listAssets(): Promise<StoredAsset[]> {
    return (await (await this.db()).getAll("assets"));
  }

  async saveAsset(asset: StoredAsset): Promise<void> {
    await (await this.db()).put("assets", asset);
  }

  async removeAsset(id: string): Promise<void> {
    await (await this.db()).delete("assets", id);
  }

  async getRecents(): Promise<string[]> {
    return decodeRecents(await (await this.db()).get("meta", "recents"));
  }

  async pushRecent(sku: string): Promise<void> {
    const db = await this.db();
    const recents = decodeRecents(await db.get("meta", "recents"));
    await db.put("meta", pushRecentSku(recents, sku), "recents");
  }

  async getLastTemplateId(): Promise<string | null> {
    return decodeLastTemplateId(await (await this.db()).get("meta", "lastTemplateId"));
  }

  async setLastTemplateId(templateId: string | null): Promise<void> {
    const db = await this.db();
    if (templateId === null) await db.delete("meta", "lastTemplateId");
    else await db.put("meta", templateId, "lastTemplateId");
  }

  async getPrintHistory(): Promise<PrintHistoryEntry[]> {
    return decodeArray<PrintHistoryEntry>(await (await this.db()).get("meta", "printHistory"));
  }

  async savePrintHistory(entries: PrintHistoryEntry[]): Promise<void> {
    await (await this.db()).put("meta", entries, "printHistory");
  }

  async getTemplateVersions(templateId: string): Promise<TemplateVersion[]> {
    return decodeArray<TemplateVersion>(
      await (await this.db()).get("meta", versionsKey(templateId)),
    );
  }

  async saveTemplateVersions(templateId: string, versions: TemplateVersion[]): Promise<void> {
    await (await this.db()).put("meta", versions, versionsKey(templateId));
  }

  async removeTemplateVersions(templateId: string): Promise<void> {
    await (await this.db()).delete("meta", versionsKey(templateId));
  }
}
