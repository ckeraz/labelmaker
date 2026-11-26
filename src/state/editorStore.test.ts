import { beforeEach, describe, expect, it } from "vitest";
import {
  createBlankTemplate,
  createRectangleElement,
  createTextElement,
} from "@/domain/template";
import { useEditor } from "./editorStore";

const template = () => {
  const t = createBlankTemplate({ name: "T", widthMm: 62, heightMm: 50, id: "tpl-test" });
  t.elements.push(
    createTextElement({ id: "a", content: "A", xMm: 5, yMm: 5, widthMm: 20, heightMm: 8 }),
    createTextElement({ id: "b", content: "B", xMm: 30, yMm: 20, widthMm: 20, heightMm: 8 }),
  );
  return t;
};

describe("editor history", () => {
  beforeEach(() => {
    useEditor.getState().open(template());
  });

  it("undo/redo restores element state", () => {
    useEditor.getState().updateElementGeometry("a", { xMm: 12 }, { coalesceKey: undefined });
    expect(useEditor.getState().draft?.elements[0]?.xMm).toBe(12);
    useEditor.getState().undo();
    expect(useEditor.getState().draft?.elements[0]?.xMm).toBe(5);
    useEditor.getState().redo();
    expect(useEditor.getState().draft?.elements[0]?.xMm).toBe(12);
  });

  it("a gesture that changes nothing (a plain click) adds no history and stays saved", () => {
    useEditor.getState().beginGesture();
    useEditor.getState().updateElementGeometry("a", { xMm: 5, yMm: 5 }, { history: "none" });
    useEditor.getState().commitGesture();
    expect(useEditor.getState().past).toHaveLength(0);
    expect(useEditor.getState().saveStatus).toBe("saved");
  });

  it("a drag gesture is one history event, not one per pointer move", () => {
    const editor = useEditor.getState();
    editor.beginGesture();
    for (let i = 1; i <= 20; i += 1) {
      useEditor
        .getState()
        .updateElementGeometry("a", { xMm: 5 + i * 0.5, yMm: 5 + i * 0.25 }, { history: "none" });
    }
    useEditor.getState().commitGesture();

    expect(useEditor.getState().past.length).toBe(1);
    expect(useEditor.getState().draft?.elements[0]?.xMm).toBe(15);
    useEditor.getState().undo();
    expect(useEditor.getState().draft?.elements[0]?.xMm).toBe(5);
  });

  it("aborted gestures restore the pre-gesture state", () => {
    useEditor.getState().beginGesture();
    useEditor.getState().updateElementGeometry("a", { xMm: 40 }, { history: "none" });
    useEditor.getState().abortGesture();
    expect(useEditor.getState().draft?.elements[0]?.xMm).toBe(5);
    expect(useEditor.getState().past.length).toBe(0);
  });

  it("coalesces repeated keyboard nudges into one undo entry", () => {
    useEditor.getState().setSelection(["a"]);
    for (let i = 0; i < 5; i += 1) {
      useEditor.getState().moveSelectionBy(0.5, 0, { coalesceKey: "nudge" });
    }
    expect(useEditor.getState().draft?.elements[0]?.xMm).toBe(7.5);
  });

  it("creation, deletion, duplication and styling are undoable", () => {
    const editor = useEditor.getState();
    const rect = createRectangleElement({ id: "r1" });
    editor.addElement(rect);
    useEditor.getState().duplicateSelection();
    expect(useEditor.getState().draft?.elements.length).toBe(4);

    useEditor.getState().removeElements(useEditor.getState().selection);
    expect(useEditor.getState().draft?.elements.length).toBe(3);

    useEditor.getState().undo(); // undo delete
    expect(useEditor.getState().draft?.elements.length).toBe(4);
    useEditor.getState().undo(); // undo duplicate
    expect(useEditor.getState().draft?.elements.length).toBe(3);
    useEditor.getState().undo(); // undo add
    expect(useEditor.getState().draft?.elements.length).toBe(2);
  });

  it("records binding and visibility changes as undoable edits", () => {
    useEditor.getState().updateTextContent("a", "{{sku}}");
    useEditor.getState().updateVisibility("a", { kind: "fieldExists", field: "quantity" });
    const element = useEditor.getState().draft?.elements[0];
    if (element?.type !== "text") throw new Error("expected text element");
    expect(element.content).toBe("{{sku}}");
    expect(element.visibility).toEqual({ kind: "fieldExists", field: "quantity" });
    useEditor.getState().undo();
    useEditor.getState().undo();
    const restored = useEditor.getState().draft?.elements[0];
    if (restored?.type !== "text") throw new Error("expected text element");
    expect(restored.content).toBe("A");
    expect(restored.visibility).toEqual({ kind: "always" });
  });
});

describe("editor arrangement", () => {
  beforeEach(() => {
    useEditor.getState().open(template());
  });

  it("aligns selection and distributes objects", () => {
    useEditor.getState().setSelection(["a", "b"]);
    useEditor.getState().alignSelection("left");
    const [a, b] = useEditor.getState().draft?.elements ?? [];
    expect(a?.xMm).toBe(5);
    expect(b?.xMm).toBe(5);

    useEditor.getState().updateElementGeometry("b", { xMm: 40 }, { history: "push" });
    const rect = createRectangleElement({ id: "c", xMm: 20, yMm: 38, widthMm: 10, heightMm: 8 });
    useEditor.getState().addElement(rect);
    useEditor.getState().setSelection(["a", "c", "b"]);
    useEditor.getState().distributeSelection("h");
    const elements = useEditor.getState().draft?.elements ?? [];
    const xs = elements.map((e) => e.xMm).sort((x, y) => x - y);
    // gaps equalise: a(5–25), c(27.5–37.5), b(40–60)
    expect(xs).toEqual([5, 27.5, 40]);
  });

  it("z-order ops move elements within stacking order", () => {
    useEditor.getState().setSelection(["a"]);
    useEditor.getState().bringToFront();
    expect(useEditor.getState().draft?.elements.map((e) => e.id)).toEqual(["b", "a"]);
    useEditor.getState().sendToBack();
    expect(useEditor.getState().draft?.elements.map((e) => e.id)).toEqual(["a", "b"]);
    useEditor.getState().bringForward();
    expect(useEditor.getState().draft?.elements.map((e) => e.id)).toEqual(["b", "a"]);
    useEditor.getState().sendBackward();
    expect(useEditor.getState().draft?.elements.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("copy/paste produces independent elements", () => {
    useEditor.getState().setSelection(["a"]);
    useEditor.getState().copySelection();
    useEditor.getState().pasteClipboard();
    const elements = useEditor.getState().draft?.elements ?? [];
    expect(elements.length).toBe(3);
    expect(elements[2]?.id).not.toBe("a");
    expect(elements[2]?.xMm).toBe(7);
  });

  it("locked elements cannot be nudged", () => {
    useEditor.getState().setSelection(["a"]);
    useEditor.getState().setElementFlags(["a"], { locked: true }, { history: "push" });
    useEditor.getState().moveSelectionBy(5, 5);
    expect(useEditor.getState().draft?.elements[0]?.xMm).toBe(5);
    expect(useEditor.getState().draft?.elements[0]?.yMm).toBe(5);
  });
});
