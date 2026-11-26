import type { Product } from "@/domain/product";
import type { LabelTemplate } from "@/domain/template";
import type { AppSettings } from "@/domain/settings";
import type { PrintHistoryEntry, TemplateVersion } from "@/domain/history";

export interface StoredAsset {
  id: string;
  name: string;
  mime: string;
  dataUrl: string;
  createdAt: number;
}

/**
 * Promise-based local persistence seam, replaceable by a REST/ERP backend
 * later. Products are keyed by normalised SKU (case-insensitive); templates and
 * assets by id; settings and meta (recents, last template) are single records.
 */
export interface StorageProvider {
  // Products — bulk load/replace plus incremental edits.
  getProducts(): Promise<Product[]>;
  getProduct(sku: string): Promise<Product | null>;
  replaceProducts(products: Product[]): Promise<void>;
  upsertProduct(product: Product): Promise<void>;
  removeProduct(sku: string): Promise<void>;

  // Templates.
  getTemplates(): Promise<LabelTemplate[]>;
  saveTemplate(template: LabelTemplate): Promise<void>;
  removeTemplate(id: string): Promise<void>;

  // Settings.
  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<void>;

  // Assets (images, stored as data URLs).
  getAsset(id: string): Promise<StoredAsset | null>;
  listAssets(): Promise<StoredAsset[]>;
  saveAsset(asset: StoredAsset): Promise<void>;
  removeAsset(id: string): Promise<void>;

  // Recent SKUs, most-recent first (capped at RECENTS_CAP).
  getRecents(): Promise<string[]>;
  pushRecent(sku: string): Promise<void>;

  // Last-used template.
  getLastTemplateId(): Promise<string | null>;
  setLastTemplateId(templateId: string | null): Promise<void>;

  // Print history, newest first (capped at PRINT_HISTORY_CAP by callers).
  getPrintHistory(): Promise<PrintHistoryEntry[]>;
  savePrintHistory(entries: PrintHistoryEntry[]): Promise<void>;

  // Restorable template snapshots, newest first, per template.
  getTemplateVersions(templateId: string): Promise<TemplateVersion[]>;
  saveTemplateVersions(templateId: string, versions: TemplateVersion[]): Promise<void>;
  removeTemplateVersions(templateId: string): Promise<void>;
}

export const RECENTS_CAP = 50;

/** Storage key for a product: trimmed, lowercased, case-insensitive lookup. */
export const productKey = (sku: string): string => sku.trim().toLowerCase();

/**
 * Pure recents mutation shared by every provider: move `sku` to the front,
 * deduplicated by normalised SKU, capped at RECENTS_CAP.
 */
export function pushRecentSku(recents: readonly string[], sku: string): string[] {
  const key = productKey(sku);
  const next = recents.filter((s) => productKey(s) !== key);
  next.unshift(sku);
  return next.slice(0, RECENTS_CAP);
}
