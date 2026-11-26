import type { Product } from "@/domain/product";
import type { ProductSource } from "./source";
import { indexProduct, searchIndexed, type IndexedProduct } from "./search";

const skuKey = (sku: string): string => sku.trim().toLowerCase();

/**
 * In-memory product source with O(1) SKU lookup and one-pass scored search.
 * Comfortable at tens of thousands of products: `replaceAll`/`upsert`/`remove`
 * maintain a lookup index (by normalised SKU) and a precomputed search index,
 * so `search` is a single scored pass with no per-keystroke re-extraction.
 */
export class LocalJsonProductSource implements ProductSource {
  private index: IndexedProduct[] = [];
  private bySku = new Map<string, IndexedProduct>();

  async findBySku(sku: string): Promise<Product | null> {
    return this.bySku.get(skuKey(sku))?.product ?? null;
  }

  async search(query: string, limit = 20): Promise<Product[]> {
    return searchIndexed(this.index, query, limit);
  }

  async list(): Promise<Product[]> {
    return this.index.map((e) => e.product);
  }

  async count(): Promise<number> {
    return this.index.length;
  }

  async upsert(product: Product): Promise<void> {
    const key = skuKey(product.sku);
    const entry = indexProduct(product);
    const existing = this.bySku.get(key);
    const at = existing ? this.index.indexOf(existing) : -1;
    if (at >= 0) this.index[at] = entry;
    else this.index.push(entry);
    this.bySku.set(key, entry);
  }

  async remove(sku: string): Promise<void> {
    const key = skuKey(sku);
    const existing = this.bySku.get(key);
    if (!existing) return;
    this.index = this.index.filter((e) => e !== existing);
    this.bySku.delete(key);
  }

  async replaceAll(products: Product[]): Promise<void> {
    this.index = products.map(indexProduct);
    this.bySku = new Map();
    for (const e of this.index) this.bySku.set(skuKey(e.product.sku), e);
  }
}
