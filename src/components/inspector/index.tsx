"use client";

import { EmptyState } from "@/components/ui/fields";
import { useEditor } from "@/state/editorStore";
import { ElementPanel } from "./ElementPanel";
import { BindableFieldsDatalist } from "./fields";
import { MultiPanel } from "./MultiPanel";
import { TemplatePanel } from "./TemplatePanel";

/**
 * Right-sidebar properties inspector: template settings when nothing is
 * selected, element settings for one selection, bulk actions for many.
 */
export function Inspector() {
  const draft = useEditor((s) => s.draft);
  const selection = useEditor((s) => s.selection);
  const element =
    draft && selection.length === 1
      ? draft.elements.find((e) => e.id === selection[0])
      : undefined;

  return (
    <div className="inspector-content">
      <BindableFieldsDatalist />
      {element ? null : (
        <div className="inspector-heading">
          <h2>{selection.length > 1 ? "Selected items" : "Template settings"}</h2>
          <p>{selection.length > 1 ? "Edit several items together" : "Select an item on the label to edit it"}</p>
        </div>
      )}
      {!draft ? (
        <EmptyState
          title="No template open"
          description="Open or create a template to edit its properties."
        />
      ) : selection.length > 1 ? (
        <MultiPanel template={draft} />
      ) : element ? (
        <ElementPanel element={element} />
      ) : (
        <TemplatePanel template={draft} />
      )}
    </div>
  );
}
