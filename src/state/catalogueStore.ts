import { create } from "zustand";
import type { Product } from "@/domain/product";
import {
  LocalJsonProductSource,
  exportCatalogue,
  parseCatalogue,
  type CatalogFormat,
  type ProductSource,
} from "@/catalogue";
import { pushRecentSku } from "@/storage";
import type { StorageProvider } from "@/storage";
import { DEMO_PRODUCTS } from "@/catalogue/demo-data";

export interface ImportReport {
  accepted: number;
  duplicates: string[];
  issues: { row: number | null; message: string }[];
  /** True when the import replaced the whole catalogue rather than merging. */
  replaced?: boolean;
  at: number;
}

interface CatalogueState {
  source: ProductSource;
  products: Product[];
  recents: string[];
  ready: boolean;
  lastImport: ImportReport | null;

  bootstrap(storage: StorageProvider, source?: ProductSource): Promise<void>;
  findBySku(sku: string): Promise<Product | null>;
  search(query: string, limit?: number): Promise<Product[]>;
  /**
   * Import a catalogue file. By default rows are merged into the current
   * catalogue (matching SKUs updated); `replace` makes the file the whole
   * catalogue. A file with no valid rows never empties the catalogue.
   */
  importText(text: string, format: CatalogFormat, options?: { replace?: boolean }): ImportReport;
  exportText(format: CatalogFormat): string;
  upsertProduct(product: Product): Promise<void>;
  removeProduct(sku: string): Promise<void>;
  addRecent(sku: string): void;
}

let storageRef: StorageProvider | null = null;
const RECENTS_LIMIT = 50;

export const useCatalogue = create<CatalogueState>((set, get) => ({
  source: new LocalJsonProductSource(),
  products: [],
  recents: [],
  ready: false,
  lastImport: null,

  async bootstrap(storage, source) {
    storageRef = storage;
    const productSource = source ?? get().source;
    let products = await storage.getProducts();
    if (products.length === 0) {
      // First run: seed the demo catalogue (master data — no quantity).
      products = DEMO_PRODUCTS.map((p) => ({ ...p }));
      await storage.replaceProducts(products);
    }
    await productSource.replaceAll(products);
    const recents = await storage.getRecents();
    set({
      source: productSource,
      products,
      recents: recents.filter((sku) => products.some((p) => p.sku === sku)),
      ready: true,
    });
  },

  findBySku(sku) {
    return get().source.findBySku(sku);
  },

  search(query, limit) {
    return get().source.search(query, limit);
  },

  importText(text, format, options) {
    const result = parseCatalogue(text, format);
    const replace = options?.replace === true && result.products.length > 0;
    // Merge: the file is the new master set for matching SKUs, plus everything
    // already present. Replace: the file is the whole catalogue.
    const merged = new Map(
      replace ? [] : get().products.map((p) => [p.sku.trim().toLowerCase(), p] as const),
    );
    for (const product of result.products) merged.set(product.sku.trim().toLowerCase(), product);
    const products = [...merged.values()];
    const known = new Set(products.map((p) => p.sku));
    set({
      products,
      recents: replace ? get().recents.filter((sku) => known.has(sku)) : get().recents,
      lastImport: {
        accepted: result.accepted,
        duplicates: result.duplicates,
        issues: result.issues,
        replaced: replace,
        at: Date.now(),
      },
    });
    void get().source.replaceAll(products);
    void storageRef?.replaceProducts(products);
    return get().lastImport!;
  },

  exportText(format) {
    return exportCatalogue(get().products, format);
  },

  async upsertProduct(product) {
    await get().source.upsert(product);
    const products = get().products.map((p) =>
      p.sku.toLowerCase() === product.sku.toLowerCase() ? product : p,
    );
    if (!products.some((p) => p.sku.toLowerCase() === product.sku.toLowerCase())) {
      products.push(product);
    }
    set({ products });
    void storageRef?.upsertProduct(product);
  },

  async removeProduct(sku) {
    await get().source.remove(sku);
    set({ products: get().products.filter((p) => p.sku !== sku) });
    void storageRef?.removeProduct(sku);
  },

  addRecent(sku) {
    const recents = pushRecentSku(get().recents, sku).slice(0, RECENTS_LIMIT);
    set({ recents });
    void storageRef?.pushRecent(sku);
  },
}));
