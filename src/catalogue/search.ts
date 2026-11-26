import type { Product } from "@/domain/product";
import { productField } from "@/domain/product";

/** One lowercased searchable field; `sku` marks the primary (highest-weight) field. */
export interface SearchField {
  text: string;
  sku: boolean;
}

/** A product plus its precomputed search fields — the catalogue keeps these indexed. */
export interface IndexedProduct {
  product: Product;
  fields: SearchField[];
}

// Tier bases make SKU matches dominant and order exact > prefix > substring >
// fuzzy. Match bonuses are small enough that they can never cross a tier gap
// (the smallest gap is 30 000), so ranking stays stable regardless of text.
const TIER_SKU_EXACT = 1_000_000;
const TIER_SKU_PREFIX = 700_000;
const TIER_SKU_SUBSTRING = 500_000;
const TIER_SKU_FUZZY = 300_000;
const TIER_FIELD_EXACT = 160_000;
const TIER_FIELD_PREFIX = 130_000;
const TIER_FIELD_SUBSTRING = 100_000;
const TIER_FIELD_FUZZY = 60_000;

/**
 * Subsequence match quality: `query` must appear in `text` in order (not
 * necessarily contiguously). Rewards consecutive runs and word-start letters
 * (`text` is already lowercased, so word characters are ASCII letters/digits).
 * Returns the (small) bonus score, or null when `query` is not a subsequence.
 */
function fuzzyScore(query: string, text: string): number | null {
  let qi = 0;
  let score = 0;
  let consecutive = 0;
  let prevMatch = -2;
  for (let ti = 0; ti < text.length && qi < query.length; ti++) {
    if (text[ti] !== query[qi]) continue;
    const prev = text[ti - 1];
    const wordStart =
      prev === undefined || !((prev >= "a" && prev <= "z") || (prev >= "0" && prev <= "9"));
    let s = 1;
    if (wordStart) s += 3;
    if (ti === prevMatch + 1) {
      consecutive++;
      s += 4 + consecutive;
    } else {
      consecutive = 0;
    }
    score += s;
    prevMatch = ti;
    qi++;
  }
  return qi === query.length ? score : null;
}

function fieldScore(field: SearchField, query: string): number {
  const t = field.text;
  const sku = field.sku;
  if (t === query) return sku ? TIER_SKU_EXACT : TIER_FIELD_EXACT;
  if (t.startsWith(query)) return sku ? TIER_SKU_PREFIX : TIER_FIELD_PREFIX;
  if (t.includes(query)) return sku ? TIER_SKU_SUBSTRING : TIER_FIELD_SUBSTRING;
  const bonus = fuzzyScore(query, t);
  return bonus === null ? 0 : (sku ? TIER_SKU_FUZZY : TIER_FIELD_FUZZY) + bonus;
}

function bestScore(fields: readonly SearchField[], query: string): number {
  let best = 0;
  for (const f of fields) {
    const s = fieldScore(f, query);
    if (s > best) best = s;
  }
  return best;
}

/**
 * Long marketing copy is kept for templates but not searched: a short query is
 * a fuzzy subsequence of almost any paragraph, which would flood the results.
 */
const UNSEARCHED_FIELDS = new Set(["longDescription"]);

/**
 * Precompute the lowercased searchable fields of a product (the search index).
 * SKU is flagged so it outranks description/option/arbitrary fields.
 */
export function indexProduct(product: Product): IndexedProduct {
  const fields: SearchField[] = [];
  for (const key of Object.keys(product)) {
    if (UNSEARCHED_FIELDS.has(key)) continue;
    const raw = product[key];
    const t = typeof raw;
    if (t !== "string" && t !== "number" && t !== "boolean") continue;
    const text = productField(product, key);
    if (text) fields.push({ text: text.toLowerCase(), sku: key === "sku" });
  }
  return { product, fields };
}

/**
 * Rank pre-indexed products against `query` in a single scored pass.
 * Empty query returns the first `limit` in catalogue order.
 */
export function searchIndexed(
  indexed: readonly IndexedProduct[],
  query: string,
  limit = 20,
): Product[] {
  const q = query.trim().toLowerCase();
  if (q === "") return indexed.slice(0, limit).map((e) => e.product);
  const scored: Array<{ product: Product; score: number; idx: number }> = [];
  for (let i = 0; i < indexed.length; i++) {
    const score = bestScore(indexed[i]!.fields, q);
    if (score > 0) scored.push({ product: indexed[i]!.product, score, idx: i });
  }
  scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return scored.slice(0, limit).map((c) => c.product);
}

/**
 * Public catalogue search over a plain product array. Ranking (best first):
 * exact SKU match, SKU prefix, SKU substring, SKU fuzzy subsequence, then the
 * same tiers on description/option/arbitrary fields. An exact SKU match always
 * ranks first.
 */
export function searchProducts(
  products: readonly Product[],
  query: string,
  limit = 20,
): Product[] {
  return searchIndexed(products.map(indexProduct), query, limit);
}
