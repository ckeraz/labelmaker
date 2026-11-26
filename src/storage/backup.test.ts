import { describe, expect, it } from "vitest";
import { DEMO_TEMPLATES } from "@/data/demo-templates";
import { defaultSettings } from "@/domain/settings";
import { makeLabelJob } from "@/domain/product";
import { cloneTemplate } from "@/domain/template";
import { MemoryStorageProvider, createBackup, parseBackup, restoreBackup } from "@/storage";

async function seeded(): Promise<MemoryStorageProvider> {
  const storage = new MemoryStorageProvider();
  await storage.replaceProducts([
    { sku: "A-1", description: "Alpha", binLocation: "A12" },
    { sku: "B-2", description: "Beta" },
  ]);
  const template = cloneTemplate(DEMO_TEMPLATES[0]!);
  await storage.saveTemplate(template);
  await storage.saveTemplateVersions(template.id, [
    { id: "v1", savedAt: 1, reason: "edit", template: cloneTemplate(template) },
  ]);
  await storage.saveSettings({ ...defaultSettings(), showPrintPreviewBeforePrint: false, scannerSuffix: "*" });
  await storage.saveAsset({ id: "asset_1", name: "logo.png", mime: "image/png", dataUrl: "data:image/png;base64,AAAA", createdAt: 1 });
  await storage.pushRecent("B-2");
  await storage.pushRecent("A-1");
  await storage.savePrintHistory([
    {
      id: "h1",
      at: 5,
      output: "print",
      templateName: template.name,
      job: makeLabelJob({ product: { sku: "A-1" }, templateId: template.id, copies: 2 }),
    },
  ]);
  return storage;
}

describe("backup and restore", () => {
  it("round-trips every kind of stored data into empty storage", async () => {
    const source = await seeded();
    const json = JSON.stringify(await createBackup(source));

    const target = new MemoryStorageProvider();
    await target.saveTemplate({ ...cloneTemplate(DEMO_TEMPLATES[1]!), id: "tpl-to-be-replaced" });
    const report = await restoreBackup(target, json);

    expect(report).toMatchObject({ products: 2, templates: 1, assets: 1, issues: [] });
    expect((await target.getProducts()).map((p) => p.sku).sort()).toEqual(["A-1", "B-2"]);
    expect((await target.getProduct("a-1"))?.binLocation).toBe("A12");
    const templates = await target.getTemplates();
    expect(templates.map((t) => t.id)).toEqual([DEMO_TEMPLATES[0]!.id]);
    expect(await target.getTemplateVersions(DEMO_TEMPLATES[0]!.id)).toHaveLength(1);
    expect((await target.getSettings()).scannerSuffix).toBe("*");
    expect((await target.getSettings()).showPrintPreviewBeforePrint).toBe(false);
    expect((await target.listAssets()).map((a) => a.id)).toEqual(["asset_1"]);
    expect(await target.getRecents()).toEqual(["A-1", "B-2"]);
    expect((await target.getPrintHistory())[0]?.job.copies).toBe(2);
  });

  it("refuses files that are not Labelmaker backups and leaves storage alone", async () => {
    const target = await seeded();
    await expect(restoreBackup(target, "not json")).rejects.toThrow(/not valid JSON/);
    await expect(restoreBackup(target, JSON.stringify([{ sku: "X" }]))).rejects.toThrow(/not a Labelmaker backup/);
    expect(await target.getProducts()).toHaveLength(2);
  });

  it("refuses a backup from a newer format", async () => {
    const backup = await createBackup(await seeded());
    expect(() => parseBackup(JSON.stringify({ ...backup, format: 99 }))).toThrow(/newer version/);
  });

  it("restores the rest when one template is broken, and reports it", async () => {
    const backup = await createBackup(await seeded());
    const json = JSON.stringify({ ...backup, templates: [...backup.templates, { id: "from-the-future", schemaVersion: 99 }] });
    const report = await restoreBackup(new MemoryStorageProvider(), json);
    expect(report.templates).toBe(1);
    expect(report.issues).toHaveLength(1);
  });
});
