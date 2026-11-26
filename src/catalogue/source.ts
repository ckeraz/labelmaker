import type { Product } from "@/domain/product";

/**
 * The seam for product catalogue sources. UI-agnostic and async: the in-memory
 * source implements it today, API/ERP/PIM sources can implement it later
 * without callers changing.
 */
export interface ProductSource {
  /** Case-insensitive exact lookup; the returned product keeps its master SKU. */
  findBySku(sku: string): Promise<Product | null>;
  /** Ranked search; `limit` defaults to 20, empty query returns catalogue head. */
  search(query: string, limit?: number): Promise<Product[]>;
  list(): Promise<Product[]>;
  count(): Promise<number>;
  upsert(product: Product): Promise<void>;
  remove(sku: string): Promise<void>;
  replaceAll(products: Product[]): Promise<void>;
}
