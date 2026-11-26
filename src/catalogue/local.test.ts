import { describe, expect, it } from "vitest";
import { LocalJsonProductSource } from "@/catalogue";

describe("LocalJsonProductSource", () => {
  it("findBySku is case-insensitive and preserves the master SKU", async () => {
    const source = new LocalJsonProductSource();
    await source.replaceAll([{ sku: "BRK-100-BLK", description: "Bracket" }]);
    const found = await source.findBySku("brk-100-blk");
    expect(found).not.toBeNull();
    expect(found!.sku).toBe("BRK-100-BLK");
    expect(await source.findBySku("nope")).toBeNull();
  });

  it("ranks search results through the search index", async () => {
    const source = new LocalJsonProductSource();
    await source.replaceAll([{ sku: "brk-100" }, { sku: "brk100x" }, { sku: "brk100" }]);
    const results = await source.search("brk100");
    expect(results.map((r) => r.sku)).toEqual(["brk100", "brk100x", "brk-100"]);
  });

  it("returns the catalogue head for an empty query", async () => {
    const source = new LocalJsonProductSource();
    await source.replaceAll([{ sku: "A1" }, { sku: "B2" }, { sku: "C3" }]);
    expect((await source.search("")).map((p) => p.sku)).toEqual(["A1", "B2", "C3"]);
  });

  it("upserts by replacing an existing SKU in place", async () => {
    const source = new LocalJsonProductSource();
    await source.upsert({ sku: "A1", description: "one" });
    await source.upsert({ sku: "B2", description: "two" });
    expect(await source.count()).toBe(2);
    await source.upsert({ sku: "a1", description: "one-updated" });
    expect(await source.count()).toBe(2);
    expect((await source.findBySku("A1"))!.description).toBe("one-updated");
    expect((await source.list()).map((p) => p.sku)).toEqual(["a1", "B2"]);
  });

  it("removes by case-insensitive SKU", async () => {
    const source = new LocalJsonProductSource();
    await source.replaceAll([{ sku: "A1" }, { sku: "B2" }]);
    await source.remove("b2");
    expect(await source.count()).toBe(1);
    expect(await source.findBySku("B2")).toBeNull();
  });

  it("replaceAll swaps the whole catalogue", async () => {
    const source = new LocalJsonProductSource();
    await source.replaceAll([{ sku: "A1" }, { sku: "B2" }]);
    await source.replaceAll([{ sku: "C3" }]);
    expect(await source.count()).toBe(1);
    expect(await source.findBySku("A1")).toBeNull();
    expect((await source.findBySku("C3"))!.sku).toBe("C3");
  });
});
