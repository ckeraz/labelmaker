import { beforeEach, expect, it, vi } from "vitest";

beforeEach(() => vi.resetModules());

async function storeWith(skus: string[]) {
  const { MemoryStorageProvider } = await import("@/storage");
  const { useCatalogue } = await import("./catalogueStore");
  const storage = new MemoryStorageProvider();
  await storage.replaceProducts(skus.map((sku) => ({ sku })));
  await useCatalogue.getState().bootstrap(storage);
  return { useCatalogue, storage };
}

const CSV = "Code,Product Name\nNEW-1,New one\nOLD-1,Updated\n";

it("merges an import into the existing catalogue by default", async () => {
  const { useCatalogue } = await storeWith(["OLD-1", "OLD-2"]);
  const report = useCatalogue.getState().importText(CSV, "csv");
  expect(report.accepted).toBe(2);
  expect(report.replaced).toBe(false);
  expect(useCatalogue.getState().products.map((p) => p.sku).sort()).toEqual(["NEW-1", "OLD-1", "OLD-2"]);
  expect(await useCatalogue.getState().findBySku("old-1")).toMatchObject({ description: "Updated" });
});

it("replaces the whole catalogue when asked, and stays findable", async () => {
  const { useCatalogue, storage } = await storeWith(["OLD-1", "OLD-2"]);
  const report = useCatalogue.getState().importText(CSV, "csv", { replace: true });
  expect(report.replaced).toBe(true);
  expect(useCatalogue.getState().products.map((p) => p.sku)).toEqual(["NEW-1", "OLD-1"]);
  expect(await useCatalogue.getState().findBySku("OLD-2")).toBeNull();
  expect(await useCatalogue.getState().findBySku("new-1")).toMatchObject({ description: "New one" });
  await vi.waitFor(async () => expect(await storage.getProducts()).toHaveLength(2));
});

it("never empties the catalogue when a replace import has no valid rows", async () => {
  const { useCatalogue } = await storeWith(["OLD-1"]);
  const report = useCatalogue.getState().importText("Name\nNo code column\n", "csv", { replace: true });
  expect(report.replaced).toBe(false);
  expect(report.issues[0]!.message).toContain("sku");
  expect(useCatalogue.getState().products.map((p) => p.sku)).toEqual(["OLD-1"]);
});
