import { describe, expect, it } from "vitest";
import type { LabelTemplate } from "@/domain/template";
import { defaultSettings } from "@/domain/settings";
import { MemoryStorageProvider, RECENTS_CAP } from "@/storage";

const template = (id: string): LabelTemplate =>
  ({ id, name: `T-${id}` }) as unknown as LabelTemplate;

const asset = (id: string) => ({
  id,
  name: `${id}.png`,
  mime: "image/png",
  dataUrl: "data:image/png;base64,AAA",
  createdAt: 123,
});

describe("MemoryStorageProvider", () => {
  it("keys products by normalised SKU (case-insensitive)", async () => {
    const s = new MemoryStorageProvider();
    await s.upsertProduct({ sku: "BRK-100", description: "Bracket" });
    expect((await s.getProduct("brk-100"))!.sku).toBe("BRK-100");
    expect(await s.getProducts()).toHaveLength(1);
    await s.removeProduct("brk-100");
    expect(await s.getProduct("BRK-100")).toBeNull();
  });

  it("replaceProducts swaps the whole product set", async () => {
    const s = new MemoryStorageProvider();
    await s.replaceProducts([{ sku: "A1" }, { sku: "B2" }]);
    expect(await s.getProducts()).toHaveLength(2);
    await s.replaceProducts([{ sku: "C3" }]);
    expect((await s.getProducts()).map((p) => p.sku)).toEqual(["C3"]);
  });

  it("stores, lists, and removes templates", async () => {
    const s = new MemoryStorageProvider();
    await s.saveTemplate(template("t1"));
    await s.saveTemplate(template("t2"));
    expect((await s.getTemplates()).map((t) => t.id).sort()).toEqual(["t1", "t2"]);
    await s.removeTemplate("t1");
    expect((await s.getTemplates()).map((t) => t.id)).toEqual(["t2"]);
  });

  it("round-trips settings without aliasing the stored object", async () => {
    const s = new MemoryStorageProvider();
    const settings = { ...defaultSettings(), rememberQuantity: true };
    await s.saveSettings(settings);
    const read = await s.getSettings();
    expect(read.rememberQuantity).toBe(true);
    read.rememberQuantity = false; // mutating the read copy must not leak back
    expect((await s.getSettings()).rememberQuantity).toBe(true);
  });

  it("stores, lists, and removes assets", async () => {
    const s = new MemoryStorageProvider();
    await s.saveAsset(asset("a1"));
    expect((await s.getAsset("a1"))!.name).toBe("a1.png");
    expect(await s.listAssets()).toHaveLength(1);
    await s.removeAsset("a1");
    expect(await s.getAsset("a1")).toBeNull();
  });

  it("caps recents at RECENTS_CAP, most-recent first, and dedupes", async () => {
    const s = new MemoryStorageProvider();
    for (let i = 0; i < 60; i++) await s.pushRecent(`SKU-${i}`);
    const recents = await s.getRecents();
    expect(recents).toHaveLength(RECENTS_CAP);
    expect(recents[0]).toBe("SKU-59");
    expect(recents[RECENTS_CAP - 1]).toBe("SKU-10");
    await s.pushRecent("SKU-59");
    const again = await s.getRecents();
    expect(again).toHaveLength(RECENTS_CAP);
    expect(again[0]).toBe("SKU-59");
    expect(again.filter((r) => r === "SKU-59")).toHaveLength(1);
  });

  it("tracks the last template id", async () => {
    const s = new MemoryStorageProvider();
    expect(await s.getLastTemplateId()).toBeNull();
    await s.setLastTemplateId("t9");
    expect(await s.getLastTemplateId()).toBe("t9");
    await s.setLastTemplateId(null);
    expect(await s.getLastTemplateId()).toBeNull();
  });
});
