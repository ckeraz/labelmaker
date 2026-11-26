import { describe, expect, it } from "vitest";
import { MemoryStorageProvider } from "@/storage";
import { DEMO_TEMPLATES } from "@/data/demo-templates";
import { useTemplateStore } from "./templateStore";
import { useEditor } from "./editorStore";
import { useJob } from "./jobStore";

describe("template bootstrap", () => {
  it("restores the same template across reloads regardless of provider order", async () => {
    // Simulate a first run: demo templates seed into empty storage.
    const storage = new MemoryStorageProvider();
    await useTemplateStore.getState().bootstrap(storage);
    const firstActive = useTemplateStore.getState().activeId;
    expect(firstActive).toBe("tpl-standard-62x50");

    // Simulate a reload where the provider returns records in a different
    // order (e.g. IndexedDB key order — ids sorted alphabetically).
    useTemplateStore.setState({ templates: [], activeId: null, ready: false });
    useEditor.getState().close();
    const scrambled = [...DEMO_TEMPLATES].reverse();
    const shuffledStorage = new MemoryStorageProvider();
    await shuffledStorage.replaceProducts([]);
    for (const t of scrambled) await shuffledStorage.saveTemplate(t);
    // carry over the persisted last-template selection from the "first run"
    await shuffledStorage.setLastTemplateId(firstActive);

    await useTemplateStore.getState().bootstrap(shuffledStorage);
    expect(useTemplateStore.getState().activeId).toBe(firstActive);
    expect(useEditor.getState().draft?.id).toBe(firstActive);
    expect(useJob.getState().templateId).toBe(firstActive);
  });

  it("prefers the polished default template when nothing was ever selected", async () => {
    const storage = new MemoryStorageProvider();
    for (const t of [...DEMO_TEMPLATES].reverse()) await storage.saveTemplate(t);
    useTemplateStore.setState({ templates: [], activeId: null, ready: false });
    useEditor.getState().close();

    await useTemplateStore.getState().bootstrap(storage);
    expect(useTemplateStore.getState().activeId).toBe("tpl-standard-62x50");
  });
});

describe("template versions", () => {
  const setup = async () => {
    const storage = new MemoryStorageProvider();
    useTemplateStore.setState({ templates: [], activeId: null, ready: false });
    useEditor.getState().close();
    await useTemplateStore.getState().bootstrap(storage);
    const id = useTemplateStore.getState().activeId!;
    return { storage, id };
  };

  it("keeps the pre-edit state when a template is first changed", async () => {
    const { id } = await setup();
    const before = useTemplateStore.getState().byId(id)!;
    const draft = { ...before, name: "Edited name" };
    await useTemplateStore.getState().persistDraft(draft);

    const versions = await useTemplateStore.getState().listVersions(id);
    expect(versions).toHaveLength(1);
    expect(versions[0]?.reason).toBe("edit");
    expect(versions[0]?.template.name).toBe(before.name);

    // A second save in the same session does not add another snapshot.
    await useTemplateStore.getState().persistDraft({ ...draft, name: "Edited again" });
    expect(await useTemplateStore.getState().listVersions(id)).toHaveLength(1);
  });

  it("does not snapshot an unchanged template twice", async () => {
    const { id } = await setup();
    expect(await useTemplateStore.getState().snapshotVersion(id, "printed")).not.toBeNull();
    expect(await useTemplateStore.getState().snapshotVersion(id, "printed")).toBeNull();
  });

  it("restores a version into the editor and keeps the replaced state recoverable", async () => {
    const { id } = await setup();
    const originalName = useTemplateStore.getState().byId(id)!.name;
    const snapshot = await useTemplateStore.getState().snapshotVersion(id, "manual");
    await useTemplateStore.getState().persistDraft({ ...useTemplateStore.getState().byId(id)!, name: "Wrong edit" });

    expect(await useTemplateStore.getState().restoreVersion(id, snapshot!.id)).toBe(true);
    expect(useTemplateStore.getState().byId(id)!.name).toBe(originalName);
    expect(useEditor.getState().draft?.name).toBe(originalName);
    const versions = await useTemplateStore.getState().listVersions(id);
    expect(versions[0]?.reason).toBe("restore");
    expect(versions[0]?.template.name).toBe("Wrong edit");
  });
});
