import {
  createBarcodeElement,
  createQrCodeElement,
  createRectangleElement,
  createTextElement,
} from "@/domain/template";
import { useEditor } from "./editorStore";
import { useJob } from "./jobStore";
import { usePrint, addCurrentJobToQueue } from "./printStore";
import { useTemplateStore } from "./templateStore";
import { fitToScreen } from "@/components/editor/viewport";
import { useUi } from "./uiStore";

export interface Command {
  id: string;
  title: string;
  section: "Product" | "Template" | "Edit" | "Insert" | "View" | "Print" | "App";
  shortcut?: string;
  keywords?: string;
  enabled?: () => boolean;
  run(): void | Promise<void>;
}

const focusElement = (id: string) => {
  document.getElementById(id)?.focus();
};

/** All palette-executable commands. The palette only renders and filters. */
export const COMMANDS: Command[] = [
  {
    id: "product.load",
    title: "Load product (focus SKU)",
    section: "Product",
    keywords: "scan sku search find",
    run: () => focusElement("sku-input"),
  },
  {
    id: "product.clear",
    title: "Clear current product",
    section: "Product",
    keywords: "reset",
    run: () => {
      useJob.getState().newLabel();
      focusElement("sku-input");
    },
  },
  {
    id: "product.new-label",
    title: "New label",
    section: "Product",
    keywords: "clear reset job",
    run: () => {
      useJob.getState().newLabel();
      focusElement("sku-input");
    },
  },
  {
    id: "template.new",
    title: "New template",
    section: "Template",
    run: () => {
      const template = useTemplateStore.getState().createTemplate({
        name: "Untitled template",
        widthMm: 62,
        heightMm: 50,
      });
      useTemplateStore.getState().setActive(template.id);
    },
  },
  {
    id: "template.save",
    title: "Save template",
    section: "Template",
    run: () => {
      const draft = useEditor.getState().draft;
      if (draft) void useTemplateStore.getState().persistDraft(draft);
    },
  },
  {
    id: "template.duplicate",
    title: "Duplicate template",
    section: "Template",
    enabled: () => useTemplateStore.getState().activeId !== null,
    run: () => {
      const state = useTemplateStore.getState();
      const copy = state.activeId ? state.duplicateTemplate(state.activeId) : null;
      if (copy) state.setActive(copy.id);
    },
  },
  {
    id: "edit.undo",
    title: "Undo",
    section: "Edit",
    shortcut: "Ctrl+Z",
    enabled: () => useEditor.getState().canUndo(),
    run: () => useEditor.getState().undo(),
  },
  {
    id: "edit.redo",
    title: "Redo",
    section: "Edit",
    shortcut: "Ctrl+Shift+Z",
    enabled: () => useEditor.getState().canRedo(),
    run: () => useEditor.getState().redo(),
  },
  {
    id: "insert.text",
    title: "Add text",
    section: "Insert",
    run: () => useEditor.getState().addElement(createTextElement({ content: "Text" })),
  },
  {
    id: "insert.barcode",
    title: "Add barcode",
    section: "Insert",
    run: () =>
      useEditor.getState().addElement(createBarcodeElement({ content: "{{sku}}" })),
  },
  {
    id: "insert.qr",
    title: "Add QR code",
    section: "Insert",
    run: () => useEditor.getState().addElement(createQrCodeElement({ content: "{{sku}}" })),
  },
  {
    id: "insert.rectangle",
    title: "Add rectangle",
    section: "Insert",
    run: () => useEditor.getState().addElement(createRectangleElement()),
  },
  {
    id: "insert.image",
    title: "Add image",
    section: "Insert",
    keywords: "logo asset",
    run: () => {
      document.getElementById("left-sidebar")?.dispatchEvent(
        new CustomEvent("labelmaker:open-tab", { detail: "assets", bubbles: true }),
      );
    },
  },
  {
    id: "view.zoom-fit",
    title: "Zoom to fit",
    section: "View",
    run: () => fitToScreen(),
  },
  {
    id: "print.preview",
    title: "Print preview",
    section: "Print",
    shortcut: "Ctrl+Shift+P",
    run: () => usePrint.getState().setPreviewOpen(true),
  },
  {
    id: "print.current",
    title: "Print current label",
    section: "Print",
    shortcut: "Ctrl+P",
    enabled: () => useJob.getState().buildJob() !== null,
    run: () => void usePrint.getState().printCurrent(),
  },
  {
    id: "print.pdf",
    title: "Export PDF",
    section: "Print",
    enabled: () => useJob.getState().buildJob() !== null,
    run: () => {
      const job = useJob.getState().buildJob();
      if (job) void usePrint.getState().exportPdf([job]);
    },
  },
  {
    id: "print.queue-add",
    title: "Add current label to print queue",
    section: "Print",
    enabled: () => useJob.getState().buildJob() !== null,
    run: () => addCurrentJobToQueue(),
  },
  {
    id: "app.settings",
    title: "Settings…",
    section: "App",
    keywords: "preferences options printer scanner backup restore",
    run: () => useUi.getState().setSettingsOpen(true),
  },
  {
    id: "app.shortcuts",
    title: "Keyboard shortcuts",
    section: "App",
    shortcut: "?",
    keywords: "help keys",
    run: () => useUi.getState().setShortcutsOpen(true),
  },
  {
    id: "app.history",
    title: "Print history",
    section: "Print",
    keywords: "reprint printed log",
    run: () => {
      document.getElementById("left-sidebar")?.dispatchEvent(
        new CustomEvent("labelmaker:open-tab", { detail: "history", bubbles: true }),
      );
    },
  },
  {
    id: "catalogue.import",
    title: "Import catalogue…",
    section: "Product",
    keywords: "json csv file load",
    run: () => {
      document.getElementById("left-sidebar")?.dispatchEvent(
        new CustomEvent("labelmaker:open-tab", { detail: "products", bubbles: true }),
      );
      document.getElementById("catalogue-import-input")?.click();
    },
  },
];
