import { create } from "zustand";
import {
  cloneTemplate,
  createBlankTemplate,
  deserializeTemplate,
  serializeTemplate,
  type LabelTemplate,
} from "@/domain/template";
import { newId } from "@/domain/id";
import {
  EDIT_SNAPSHOT_GAP_MS,
  pushVersion,
  type TemplateVersion,
  type TemplateVersionReason,
} from "@/domain/history";
import type { StorageProvider } from "@/storage";
import { DEMO_TEMPLATES } from "@/data/demo-templates";
import { useEditor } from "./editorStore";
import { useJob } from "./jobStore";
import { useSettings } from "./settingsStore";

export interface TemplateImportReport {
  imported: LabelTemplate[];
  issues: { row: number | null; message: string }[];
}

interface TemplateState {
  templates: LabelTemplate[];
  activeId: string | null;
  ready: boolean;

  bootstrap(storage: StorageProvider): Promise<void>;
  byId(id: string | null | undefined): LabelTemplate | undefined;
  createTemplate(init: { name: string; widthMm: number; heightMm: number }): LabelTemplate;
  duplicateTemplate(id: string): LabelTemplate | null;
  deleteTemplate(id: string): void;
  renameTemplate(id: string, name: string): void;
  toggleFavorite(id: string): void;
  setActive(id: string): void;
  importTemplates(json: string): TemplateImportReport;
  exportTemplate(id: string): string;
  /** Autosave sink for the editor's working draft. */
  persistDraft(draft: LabelTemplate): Promise<void>;

  /** Restorable snapshots of one template, newest first. */
  listVersions(id: string): Promise<TemplateVersion[]>;
  /** Snapshot the stored template; skipped when identical to the newest snapshot. */
  snapshotVersion(id: string, reason: TemplateVersionReason): Promise<TemplateVersion | null>;
  /** Replace a template with a snapshot (the current state is snapshotted first). */
  restoreVersion(id: string, versionId: string): Promise<boolean>;
}

let storageRef: StorageProvider | null = null;

/** First-run default when no preference has ever been stored. */
const DEFAULT_FALLBACK_TEMPLATE_ID = "tpl-standard-62x50";

const byIdIn = (templates: LabelTemplate[], id: string | null | undefined) =>
  templates.find((t) => t.id === id);

/** Content identity for snapshot de-duplication: timestamps don't count. */
const contentKey = (t: LabelTemplate): string => {
  const { updatedAt: _u, createdAt: _c, ...rest } = t;
  return JSON.stringify(rest);
};

const makeVersion = (template: LabelTemplate, reason: TemplateVersionReason): TemplateVersion => ({
  id: newId("ver"),
  savedAt: Date.now(),
  reason,
  template: cloneTemplate(template),
});

export const useTemplateStore = create<TemplateState>((set, get) => ({
  templates: [],
  activeId: null,
  ready: false,

  async bootstrap(storage) {
    storageRef = storage;
    let templates = await storage.getTemplates();
    if (templates.length === 0) {
      // First run: seed the demo template set and persist it.
      templates = DEMO_TEMPLATES.map((t) => cloneTemplate(t));
      for (const t of templates) await storage.saveTemplate(t);
    }
    const lastId = await storage.getLastTemplateId();
    const preferred =
      useSettings.getState().settings.defaultTemplateId ?? lastId ?? DEFAULT_FALLBACK_TEMPLATE_ID;
    const active = byIdIn(templates, preferred) ?? templates[0];
    set({
      templates,
      activeId: active?.id ?? null,
      ready: true,
    });
    if (active) {
      // Persist the active template so reloads restore it even when the
      // provider returns records in a different order (IDB keys sort by id).
      void storage.setLastTemplateId(active.id);
      useEditor.getState().open(active);
      useJob.getState().setTemplate(active.id);
    }
  },

  byId(id) {
    return byIdIn(get().templates, id);
  },

  createTemplate(init) {
    const template = createBlankTemplate({
      name: init.name,
      widthMm: init.widthMm,
      heightMm: init.heightMm,
      id: newId("tpl"),
    });
    set({ templates: [...get().templates, template], activeId: template.id });
    useJob.getState().setTemplate(template.id);
    useEditor.getState().open(template);
    void storageRef?.saveTemplate(template);
    return template;
  },

  duplicateTemplate(id) {
    const source = byIdIn(get().templates, id);
    if (!source) return null;
    const copy = cloneTemplate(source);
    copy.id = newId("tpl");
    copy.name = `${source.name} copy`;
    copy.createdAt = Date.now();
    copy.updatedAt = Date.now();
    set({ templates: [...get().templates, copy] });
    void storageRef?.saveTemplate(copy);
    return copy;
  },

  deleteTemplate(id) {
    const templates = get().templates;
    if (templates.length <= 1) return; // always keep one template
    const remaining = templates.filter((t) => t.id !== id);
    if (remaining.length === templates.length) return;
    const wasActive = get().activeId === id;
    const active = wasActive ? remaining[0] : byIdIn(remaining, get().activeId);
    set({ templates: remaining, activeId: active?.id ?? null });
    void storageRef?.removeTemplate(id);
    void storageRef?.removeTemplateVersions(id);
    // Only re-open the editor when the open template was deleted — deleting an
    // unrelated template must not clobber unsaved draft edits.
    if (wasActive && active) {
      useEditor.getState().open(active);
      useJob.getState().setTemplate(active.id);
    }
  },

  renameTemplate(id, name) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const templates = get().templates.map((t) =>
      t.id === id ? { ...t, name: trimmed, updatedAt: Date.now() } : t,
    );
    set({ templates });
    const updated = byIdIn(templates, id);
    if (updated) {
      void storageRef?.saveTemplate(updated);
      if (get().activeId === id && useEditor.getState().draft?.id === id) {
        useEditor.getState().setTemplateMeta({ name: trimmed }, { history: "none" });
      }
    }
  },

  toggleFavorite(id) {
    const templates = get().templates.map((t) =>
      t.id === id ? { ...t, favorite: !t.favorite } : t,
    );
    set({ templates });
    const updated = byIdIn(templates, id);
    if (updated) void storageRef?.saveTemplate(updated);
  },

  setActive(id) {
    const template = byIdIn(get().templates, id);
    if (!template) return;
    set({ activeId: id });
    useJob.getState().setTemplate(id);
    useEditor.getState().open(template);
    void storageRef?.setLastTemplateId(id);
    const settings = useSettings.getState().settings;
    if (settings.defaultTemplateId === id) void storageRef?.saveSettings(settings);
  },

  importTemplates(json) {
    const issues: TemplateImportReport["issues"] = [];
    const imported: LabelTemplate[] = [];
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      return { imported, issues: [{ row: null, message: "File is not valid JSON" }] };
    }
    const entries = Array.isArray(raw) ? raw : [raw];
    entries.forEach((entry, index) => {
      try {
        const template = deserializeTemplate(JSON.stringify(entry));
        // Imported templates must not collide with existing ids.
        if (byIdIn(get().templates, template.id) || byIdIn(imported, template.id)) {
          template.id = newId("tpl");
        }
        imported.push(template);
      } catch (err) {
        issues.push({
          row: index + 1,
          message: err instanceof Error ? err.message : "Invalid template",
        });
      }
    });
    if (imported.length > 0) {
      set({ templates: [...get().templates, ...imported] });
      for (const t of imported) void storageRef?.saveTemplate(t);
    }
    return { imported, issues };
  },

  exportTemplate(id) {
    const template = byIdIn(get().templates, id);
    if (!template) throw new Error(`Unknown template ${id}`);
    return serializeTemplate(template);
  },

  async persistDraft(draft) {
    const stored = byIdIn(get().templates, draft.id);
    const templates = get().templates.map((t) => (t.id === draft.id ? cloneTemplate(draft) : t));
    if (!templates.some((t) => t.id === draft.id)) templates.push(cloneTemplate(draft));
    set({ templates });
    // Keep the pre-edit state once per editing session (see EDIT_SNAPSHOT_GAP_MS)
    // so a wrong edit can be undone after the undo history is gone.
    if (stored && storageRef && contentKey(stored) !== contentKey(draft)) {
      const versions = await storageRef.getTemplateVersions(draft.id);
      const newest = versions[0];
      const stale = !newest || Date.now() - newest.savedAt > EDIT_SNAPSHOT_GAP_MS;
      if (stale && (!newest || contentKey(newest.template) !== contentKey(stored))) {
        await storageRef.saveTemplateVersions(
          draft.id,
          pushVersion(versions, makeVersion(stored, "edit")),
        );
      }
    }
    await storageRef?.saveTemplate(draft);
    if (get().activeId === draft.id) useJob.getState().setTemplate(draft.id);
  },

  async listVersions(id) {
    return storageRef ? storageRef.getTemplateVersions(id) : [];
  },

  async snapshotVersion(id, reason) {
    const template = byIdIn(get().templates, id);
    if (!template || !storageRef) return null;
    const versions = await storageRef.getTemplateVersions(id);
    const newest = versions[0];
    if (newest && contentKey(newest.template) === contentKey(template)) return null;
    const version = makeVersion(template, reason);
    await storageRef.saveTemplateVersions(id, pushVersion(versions, version));
    return version;
  },

  async restoreVersion(id, versionId) {
    if (!storageRef) return false;
    const versions = await storageRef.getTemplateVersions(id);
    const version = versions.find((v) => v.id === versionId);
    const current = byIdIn(get().templates, id);
    if (!version || !current) return false;
    // The state being replaced stays recoverable too.
    if (contentKey(current) !== contentKey(version.template)) {
      await storageRef.saveTemplateVersions(id, pushVersion(versions, makeVersion(current, "restore")));
    }
    const restored: LabelTemplate = { ...cloneTemplate(version.template), id, updatedAt: Date.now() };
    set({ templates: get().templates.map((t) => (t.id === id ? restored : t)) });
    await storageRef.saveTemplate(restored);
    if (get().activeId === id) {
      useEditor.getState().open(restored);
      useJob.getState().setTemplate(id);
    }
    return true;
  },
}));
