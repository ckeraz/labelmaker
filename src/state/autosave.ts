import { useEditor } from "./editorStore";
import { useTemplateStore } from "./templateStore";

const AUTOSAVE_DELAY_MS = 800;

/**
 * Template autosave: debounce editor draft changes, persist through the
 * template store, and keep the save-state indicator honest
 * (Unsaved changes → Saving… → Saved). Runtime quantity is never persisted —
 * it lives in the job store only.
 */
export function startAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;

  return useEditor.subscribe((state, prev) => {
    if (state.draft === prev.draft || !state.draft) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const draft = useEditor.getState().draft;
      if (!draft) return;
      useEditor.getState().setSaveStatus("saving");
      void useTemplateStore
        .getState()
        .persistDraft(draft)
        .then(() => {
          // Only report Saved when no further edits landed while persisting.
          if (useEditor.getState().draft === draft) {
            useEditor.getState().setSaveStatus("saved");
          }
        });
    }, AUTOSAVE_DELAY_MS);
  });
}
