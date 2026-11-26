import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import { searchProducts } from "@/catalogue";

const skus = (products: Product[]): string[] => products.map((p) => p.sku);

describe("searchProducts ranking", () => {
  it("orders exact SKU match before prefix before fuzzy subsequence", () => {
    const exact: Product = { sku: "brk100" };
    const prefix: Product = { sku: "brk100x" };
    const fuzzy: Product = { sku: "brk-100" };
    // Scrambled input proves ranking, not input order.
    expect(skus(searchProducts([fuzzy, prefix, exact], "brk100"))).toEqual([
      "brk100",
      "brk100x",
      "brk-100",
    ]);
  });

  it("always ranks an exact SKU match first among many matches", () => {
    const products: Product[] = [
      { sku: "BRK-100-BLK", description: "bracket" },
      { sku: "brk100" },
      { sku: "brk100x", description: "brk100 extra" },
    ];
    expect(skus(searchProducts(products, "brk100"))[0]!).toBe("brk100");
  });

  it("finds a substring in the description", () => {
    const products: Product[] = [{ sku: "AAA", description: "Blue widget bracket" }];
    expect(skus(searchProducts(products, "widget"))).toEqual(["AAA"]);
  });

  it("matches a fuzzy subsequence like bk100 against BRK-100-BLK", () => {
    const products: Product[] = [
      { sku: "BRK-100-BLK", description: "Angle Bracket, Black" },
    ];
    expect(skus(searchProducts(products, "bk100"))).toEqual(["BRK-100-BLK"]);
  });

  it("searches arbitrary string fields too", () => {
    const products: Product[] = [{ sku: "X1", binLocation: "Aisle-7" }];
    expect(skus(searchProducts(products, "aisle"))).toEqual(["X1"]);
  });

  it("returns the first N in catalogue order for an empty query", () => {
    const products: Product[] = Array.from({ length: 30 }, (_, i) => ({
      sku: `SKU-${i}`,
    }));
    expect(skus(searchProducts(products, "   "))).toEqual(
      products.slice(0, 20).map((p) => p.sku),
    );
  });

  it("honours the result limit", () => {
    const products: Product[] = Array.from({ length: 30 }, (_, i) => ({
      sku: `BRK-${i}`,
    }));
    expect(searchProducts(products, "brk", 5)).toHaveLength(5);
  });
});
