import type { Product } from "@/domain/product";
import type { LabelTemplate } from "@/domain/template";
import { defaultSettings, type AppSettings } from "@/domain/settings";
import type { PrintHistoryEntry, TemplateVersion } from "@/domain/history";
import {
  productKey,
  pushRecentSku,
  type StorageProvider,
  type StoredAsset,
} from "./provider";

/** In-memory `StorageProvider`, used by tests and as a non-persistent fallback. */
export class MemoryStorageProvider implements StorageProvider {
  private products = new Map<string, Product>();
  private templates = new Map<string, LabelTemplate>();
  private assets = new Map<string, StoredAsset>();
  private settings: AppSettings = defaultSettings();
  private recents: string[] = [];
  private lastTemplateId: string | null = null;
  private printHistory: PrintHistoryEntry[] = [];
  private templateVersions = new Map<string, TemplateVersion[]>();

  async getProducts(): Promise<Product[]> {
    return [...this.products.values()];
  }

  async getProduct(sku: string): Promise<Product | null> {
    return this.products.get(productKey(sku)) ?? null;
  }

  async replaceProducts(products: Product[]): Promise<void> {
    this.products = new Map(products.map((p) => [productKey(p.sku), p]));
  }

  async upsertProduct(product: Product): Promise<void> {
    this.products.set(productKey(product.sku), product);
  }

  async removeProduct(sku: string): Promise<void> {
    this.products.delete(productKey(sku));
  }

  async getTemplates(): Promise<LabelTemplate[]> {
    return [...this.templates.values()];
  }

  async saveTemplate(template: LabelTemplate): Promise<void> {
    this.templates.set(template.id, template);
  }

  async removeTemplate(id: string): Promise<void> {
    this.templates.delete(id);
  }

  async getSettings(): Promise<AppSettings> {
    return { ...this.settings, printerMarginMm: { ...this.settings.printerMarginMm } };
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    this.settings = { ...settings, printerMarginMm: { ...settings.printerMarginMm } };
  }

  async getAsset(id: string): Promise<StoredAsset | null> {
    return this.assets.get(id) ?? null;
  }

  async listAssets(): Promise<StoredAsset[]> {
    return [...this.assets.values()];
  }

  async saveAsset(asset: StoredAsset): Promise<void> {
    this.assets.set(asset.id, asset);
  }

  async removeAsset(id: string): Promise<void> {
    this.assets.delete(id);
  }

  async getRecents(): Promise<string[]> {
    return [...this.recents];
  }

  async pushRecent(sku: string): Promise<void> {
    this.recents = pushRecentSku(this.recents, sku);
  }

  async getLastTemplateId(): Promise<string | null> {
    return this.lastTemplateId;
  }

  async setLastTemplateId(templateId: string | null): Promise<void> {
    this.lastTemplateId = templateId;
  }

  async getPrintHistory(): Promise<PrintHistoryEntry[]> {
    return [...this.printHistory];
  }

  async savePrintHistory(entries: PrintHistoryEntry[]): Promise<void> {
    this.printHistory = [...entries];
  }

  async getTemplateVersions(templateId: string): Promise<TemplateVersion[]> {
    return [...(this.templateVersions.get(templateId) ?? [])];
  }

  async saveTemplateVersions(templateId: string, versions: TemplateVersion[]): Promise<void> {
    this.templateVersions.set(templateId, [...versions]);
  }

  async removeTemplateVersions(templateId: string): Promise<void> {
    this.templateVersions.delete(templateId);
  }
}
