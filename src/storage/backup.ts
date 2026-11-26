import { z } from "zod";
import { productCatalogueSchema, type Product } from "@/domain/product";
import { deserializeTemplate, type LabelTemplate } from "@/domain/template";
import { appSettingsSchema, type AppSettings } from "@/domain/settings";
import type { PrintHistoryEntry, TemplateVersion } from "@/domain/history";
import type { StorageProvider, StoredAsset } from "./provider";

export const BACKUP_FORMAT = 1;

/**
 * Everything the app stores locally, in one file. Templates, catalogue and
 * settings are validated on restore; print history and template versions are
 * app-written and only shape-checked.
 */
export interface BackupFile {
  app: "labelmaker";
  format: number;
  exportedAt: number;
  products: Product[];
  templates: LabelTemplate[];
  /** Null when the stored settings could not be read; defaults apply on restore. */
  settings: AppSettings | null;
  assets: StoredAsset[];
  recents: string[];
  printHistory: PrintHistoryEntry[];
  templateVersions: Record<string, TemplateVersion[]>;
}

export interface RestoreReport {
  products: number;
  templates: number;
  assets: number;
  issues: { row: number | null; message: string }[];
}

const assetSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  mime: z.string(),
  dataUrl: z.string().min(1),
  createdAt: z.number(),
});

const backupEnvelopeSchema = z.object({
  app: z.literal("labelmaker"),
  format: z.number().int().positive(),
  exportedAt: z.number(),
  products: z.unknown(),
  templates: z.array(z.unknown()),
  settings: z.unknown(),
  assets: z.array(z.unknown()),
  recents: z.array(z.string()).default([]),
  printHistory: z.array(z.unknown()).default([]),
  templateVersions: z.record(z.string(), z.array(z.unknown())).default({}),
});

export async function createBackup(storage: StorageProvider): Promise<BackupFile> {
  const templates = await storage.getTemplates();
  const templateVersions: Record<string, TemplateVersion[]> = {};
  for (const t of templates) {
    const versions = await storage.getTemplateVersions(t.id);
    if (versions.length > 0) templateVersions[t.id] = versions;
  }
  return {
    app: "labelmaker",
    format: BACKUP_FORMAT,
    exportedAt: Date.now(),
    products: await storage.getProducts(),
    templates,
    settings: await storage.getSettings(),
    assets: await storage.listAssets(),
    recents: await storage.getRecents(),
    printHistory: await storage.getPrintHistory(),
    templateVersions,
  };
}

/** File name like `labelmaker-backup-2026-11-06.json`. */
export function backupFileName(at = Date.now()): string {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `labelmaker-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

/** Parse and validate a backup file. Throws with a readable message when unusable. */
export function parseBackup(json: string): { backup: BackupFile; issues: RestoreReport["issues"] } {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error("The file is not valid JSON.");
  }
  const envelope = backupEnvelopeSchema.safeParse(raw);
  if (!envelope.success) {
    throw new Error("This is not a Labelmaker backup file.");
  }
  if (envelope.data.format > BACKUP_FORMAT) {
    throw new Error(
      `This backup was made by a newer version of Labelmaker (format ${envelope.data.format}).`,
    );
  }
  const issues: RestoreReport["issues"] = [];

  const products = productCatalogueSchema.safeParse(envelope.data.products);
  if (!products.success) throw new Error("The product catalogue in this backup is invalid.");

  const templates: LabelTemplate[] = [];
  envelope.data.templates.forEach((entry, index) => {
    try {
      templates.push(deserializeTemplate(JSON.stringify(entry)));
    } catch (err) {
      issues.push({
        row: index + 1,
        message: `Template skipped: ${err instanceof Error ? err.message : "invalid"}`,
      });
    }
  });
  if (templates.length === 0) throw new Error("The backup contains no usable templates.");

  const settings = appSettingsSchema.safeParse(envelope.data.settings);
  if (!settings.success) issues.push({ row: null, message: "Settings were invalid and were reset." });

  const assets: StoredAsset[] = [];
  envelope.data.assets.forEach((entry, index) => {
    const parsed = assetSchema.safeParse(entry);
    if (parsed.success) assets.push(parsed.data);
    else issues.push({ row: index + 1, message: "Image skipped: invalid record." });
  });

  const templateVersions: Record<string, TemplateVersion[]> = {};
  for (const [id, versions] of Object.entries(envelope.data.templateVersions)) {
    const kept: TemplateVersion[] = [];
    for (const v of versions as Partial<TemplateVersion>[]) {
      try {
        if (!v || typeof v.id !== "string" || typeof v.savedAt !== "number") continue;
        kept.push({
          id: v.id,
          savedAt: v.savedAt,
          reason: v.reason ?? "manual",
          template: deserializeTemplate(JSON.stringify(v.template)),
        });
      } catch {
        /* a broken snapshot is not worth failing the restore */
      }
    }
    if (kept.length > 0) templateVersions[id] = kept;
  }

  return {
    backup: {
      app: "labelmaker",
      format: envelope.data.format,
      exportedAt: envelope.data.exportedAt,
      products: products.data,
      templates,
      settings: settings.success ? settings.data : null,
      assets,
      recents: envelope.data.recents,
      printHistory: envelope.data.printHistory as PrintHistoryEntry[],
      templateVersions,
    },
    issues,
  };
}

/**
 * Replace everything in storage with the backup's contents. Callers reload
 * the app afterwards so every store re-bootstraps from the restored data.
 */
export async function restoreBackup(
  storage: StorageProvider,
  json: string,
): Promise<RestoreReport> {
  const { backup, issues } = parseBackup(json);

  await storage.replaceProducts(backup.products);

  for (const existing of await storage.getTemplates()) {
    await storage.removeTemplate(existing.id);
    await storage.removeTemplateVersions(existing.id);
  }
  for (const t of backup.templates) await storage.saveTemplate(t);
  for (const [id, versions] of Object.entries(backup.templateVersions)) {
    await storage.saveTemplateVersions(id, versions);
  }

  if (backup.settings) await storage.saveSettings(backup.settings);

  for (const existing of await storage.listAssets()) await storage.removeAsset(existing.id);
  for (const a of backup.assets) await storage.saveAsset(a);

  // pushRecent prepends, so push oldest first to end with the same order.
  for (const sku of [...backup.recents].reverse()) await storage.pushRecent(sku);
  await storage.savePrintHistory(backup.printHistory);

  const lastTemplate = backup.settings?.defaultTemplateId ?? backup.templates[0]?.id ?? null;
  await storage.setLastTemplateId(lastTemplate);

  return {
    products: backup.products.length,
    templates: backup.templates.length,
    assets: backup.assets.length,
    issues,
  };
}
