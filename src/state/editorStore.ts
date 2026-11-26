import { create } from "zustand";
import {
  cloneTemplate,
  type ElementBase,
  type LabelElement,
  type LabelTemplate,
  type TextStyle,
} from "@/domain/template";
import { clamp, roundMm } from "@/domain/units";
import { newId } from "@/domain/id";

/** Transient alignment guide shown while dragging/resizing. */
export interface SnapGuide {
  orientation: "vertical" | "horizontal";
  positionMm: number;
}

export type SaveStatus = "idle" | "unsaved" | "saving" | "saved";

export type AlignMode =
  | "left"
  | "right"
  | "top"
  | "bottom"
  | "centerH"
  | "centerV";

type ElementGeometry = Pick<
  ElementBase,
  "xMm" | "yMm" | "widthMm" | "heightMm" | "rotationDeg"
>;

interface EditorSnapshot {
  draft: LabelTemplate;
  selection: string[];
}

export interface HistoryOptions {
  /** "push" = new undo entry; "coalesce" = merge with recent entry; "none". */
  history?: "push" | "coalesce" | "none";
  coalesceKey?: string;
}

interface EditorState {
  draft: LabelTemplate | null;
  selection: string[];
  editingTextId: string | null;
  clipboard: LabelElement[];
  zoom: number;
  guides: SnapGuide[];
  saveStatus: SaveStatus;
  past: EditorSnapshot[];
  future: EditorSnapshot[];

  /* lifecycle */
  open(template: LabelTemplate): void;
  close(): void;

  /* selection */
  setSelection(ids: string[]): void;
  toggleSelected(id: string): void;

  /* mutations */
  setTemplateMeta(
    patch: Partial<
      Pick<
        LabelTemplate,
        | "name"
        | "description"
        | "widthMm"
        | "heightMm"
        | "marginMm"
        | "background"
        | "gridSizeMm"
        | "snapToGrid"
        | "snapToElements"
        | "associations"
      >
    >,
    opts?: HistoryOptions,
  ): void;
  addElement(element: LabelElement, opts?: { select?: boolean }): void;
  removeElements(ids: string[]): void;
  updateElement<T extends LabelElement>(
    id: string,
    patch: Partial<T>,
    opts?: HistoryOptions,
  ): void;
  updateElementGeometry(
    id: string,
    box: Partial<ElementGeometry>,
    opts?: HistoryOptions,
  ): void;
  updateTextContent(id: string, content: string, opts?: HistoryOptions): void;
  updateTextStyle(id: string, patch: Partial<TextStyle>, opts?: HistoryOptions): void;
  updateVisibility(
    id: string,
    rule: LabelElement["visibility"],
    opts?: HistoryOptions,
  ): void;
  setElementFlags(
    ids: string[],
    flags: Partial<Pick<ElementBase, "locked" | "hidden">>,
    opts?: HistoryOptions,
  ): void;
  moveSelectionBy(dxMm: number, dyMm: number, opts?: HistoryOptions): void;

  /* arrangement */
  duplicateSelection(): void;
  copySelection(): void;
  pasteClipboard(): void;
  bringForward(): void;
  sendBackward(): void;
  bringToFront(): void;
  sendToBack(): void;
  alignSelection(mode: AlignMode): void;
  distributeSelection(axis: "h" | "v"): void;

  /* gestures: one undo entry per drag/resize/rotate */
  beginGesture(): void;
  commitGesture(): void;
  abortGesture(): void;

  /* history */
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;

  /* viewport + save state */
  setZoom(zoom: number): void;
  setGuides(guides: SnapGuide[]): void;
  setEditingText(id: string | null): void;
  setSaveStatus(status: SaveStatus): void;
}

const HISTORY_LIMIT = 100;
const COALESCE_WINDOW_MS = 1200;

let gestureBase: EditorSnapshot | null = null;
let lastCoalesce: { key: string; at: number } | null = null;

const snapshotOf = (state: EditorState): EditorSnapshot => {
  if (!state.draft) throw new Error("Editor has no open template");
  return {
    draft: cloneTemplate(state.draft),
    selection: [...state.selection],
  };
};

/** Undo/redo bookkeeping shared by every mutation (called inside the store). */
const shouldMerge = (opts: HistoryOptions | undefined, pastLength: number) => {
  if (opts?.history !== "coalesce" || !opts.coalesceKey || !lastCoalesce) return false;
  return (
    pastLength > 0 &&
    lastCoalesce.key === opts.coalesceKey &&
    Date.now() - lastCoalesce.at < COALESCE_WINDOW_MS
  );
};

/** Clamp element geometry to sane values on the label. */
const sanitiseBox = (
  box: ElementGeometry,
  template: LabelTemplate,
): ElementGeometry => {
  const widthMm = clamp(roundMm(box.widthMm), 0, template.widthMm * 4);
  const heightMm = clamp(roundMm(box.heightMm), 0, template.heightMm * 4);
  return {
    xMm: roundMm(box.xMm),
    yMm: roundMm(box.yMm),
    widthMm,
    heightMm,
    rotationDeg: ((box.rotationDeg % 360) + 360) % 360,
  };
};

const reorder = (
  elements: LabelElement[],
  ids: string[],
  move: (index: number, max: number) => number,
): LabelElement[] => {
  const next = [...elements];
  for (const id of ids) {
    const from = next.findIndex((e) => e.id === id);
    if (from < 0) continue;
    const [el] = next.splice(from, 1);
    if (!el) continue;
    next.splice(clamp(move(from, next.length), 0, next.length), 0, el);
  }
  return next;
};

export const useEditor = create<EditorState>((set, get) => {
  /** Captures `prev` as the single undo entry for a change (or coalesces it). */
  const record = (prev: EditorSnapshot | null, opts?: HistoryOptions) => {
    if (!prev || opts?.history === "none") return;
    const state = get();
    const key = opts?.coalesceKey;
    if (shouldMerge(opts, state.past.length)) {
      lastCoalesce = { key: key as string, at: Date.now() };
      return;
    }
    lastCoalesce = key ? { key, at: Date.now() } : null;
    set({
      past: [...state.past, prev].slice(-HISTORY_LIMIT),
      future: [],
      saveStatus: "unsaved",
    });
  };

  return ({
  draft: null,
  selection: [],
  editingTextId: null,
  clipboard: [],
  zoom: 1,
  guides: [],
  saveStatus: "idle",
  past: [],
  future: [],

  open(template) {
    gestureBase = null;
    lastCoalesce = null;
    set({
      draft: cloneTemplate(template),
      selection: [],
      editingTextId: null,
      zoom: 1,
      guides: [],
      saveStatus: "saved",
      past: [],
      future: [],
    });
  },

  close() {
    gestureBase = null;
    lastCoalesce = null;
    set({
      draft: null,
      selection: [],
      editingTextId: null,
      guides: [],
      saveStatus: "idle",
      past: [],
      future: [],
    });
  },

  setSelection(ids) {
    set({ selection: ids.filter((id) => get().draft?.elements.some((e) => e.id === id)) });
  },

  toggleSelected(id) {
    const selection = get().selection;
    set({
      selection: selection.includes(id)
        ? selection.filter((s) => s !== id)
        : [...selection, id],
    });
  },

  setTemplateMeta(patch, opts) {
    const state = get();
    if (!state.draft) return;
    const prev = opts?.history === "none" ? null : snapshotOf(state);
    const draft = { ...state.draft, ...patch, updatedAt: Date.now() };
    if (patch.widthMm !== undefined || patch.heightMm !== undefined) {
      draft.elements = draft.elements.map((el) => ({
        ...el,
        xMm: clamp(el.xMm, -draft.widthMm, draft.widthMm * 2),
        yMm: clamp(el.yMm, -draft.heightMm, draft.heightMm * 2),
      }));
    }
    set({ draft });
    record(prev, opts ?? { coalesceKey: "templateMeta" });
  },

  addElement(element, opts) {
    const state = get();
    if (!state.draft) return;
    const prev = snapshotOf(state);
    set({
      draft: {
        ...state.draft,
        elements: [...state.draft.elements, element],
        updatedAt: Date.now(),
      },
      selection: opts?.select === false ? state.selection : [element.id],
    });
    record(prev);
  },

  removeElements(ids) {
    const state = get();
    if (!state.draft) return;
    const removing = new Set(ids);
    if (!state.draft.elements.some((e) => removing.has(e.id))) return;
    const prev = snapshotOf(state);
    set({
      draft: {
        ...state.draft,
        elements: state.draft.elements.filter((e) => !removing.has(e.id)),
        updatedAt: Date.now(),
      },
      selection: state.selection.filter((id) => !removing.has(id)),
    });
    record(prev);
  },

  updateElement(id, patch, opts) {
    const state = get();
    if (!state.draft) return;
    const target = state.draft.elements.find((e) => e.id === id);
    if (!target) return;
    const prev = opts?.history === "none" ? null : snapshotOf(state);
    set({
      draft: {
        ...state.draft,
        elements: state.draft.elements.map((e) =>
          e.id === id ? ({ ...e, ...patch, id, type: e.type } as LabelElement) : e,
        ),
        updatedAt: Date.now(),
      },
    });
    record(prev, opts ?? { coalesceKey: `el:${id}` });
  },

  updateElementGeometry(id, box, opts) {
    const state = get();
    const template = state.draft;
    if (!template) return;
    const target = template.elements.find((e) => e.id === id);
    if (!target) return;
    const prev = opts?.history === "none" ? null : snapshotOf(state);
    const merged = sanitiseBox({ ...target, ...box }, template);
    set({
      draft: {
        ...template,
        elements: template.elements.map((e) => (e.id === id ? { ...e, ...merged } : e)),
        updatedAt: Date.now(),
      },
    });
    record(prev, opts ?? { coalesceKey: `geom:${id}` });
  },

  updateTextContent(id, content, opts) {
    get().updateElement(id, { content } as Partial<LabelElement>, opts ?? {
      coalesceKey: `content:${id}`,
    });
  },

  updateTextStyle(id, patch, opts) {
    const state = get();
    if (!state.draft) return;
    const target = state.draft.elements.find((e) => e.id === id);
    if (!target || target.type !== "text") return;
    const prev = opts?.history === "none" ? null : snapshotOf(state);
    set({
      draft: {
        ...state.draft,
        elements: state.draft.elements.map((e) =>
          e.id === id && e.type === "text"
            ? { ...e, style: { ...e.style, ...patch } }
            : e,
        ),
        updatedAt: Date.now(),
      },
    });
    record(prev, opts ?? { coalesceKey: `style:${id}` });
  },

  updateVisibility(id, rule, opts) {
    get().updateElement(id, { visibility: rule } as Partial<LabelElement>, opts);
  },

  setElementFlags(ids, flags, opts) {
    const state = get();
    if (!state.draft) return;
    const flagged = new Set(ids);
    const prev = opts?.history === "none" ? null : snapshotOf(state);
    set({
      draft: {
        ...state.draft,
        elements: state.draft.elements.map((e) =>
          flagged.has(e.id) ? { ...e, ...flags } : e,
        ),
        updatedAt: Date.now(),
      },
    });
    record(prev, opts);
  },

  moveSelectionBy(dxMm, dyMm, opts) {
    const state = get();
    if (!state.draft || state.selection.length === 0) return;
    const moving = new Set(state.selection);
    const prev = opts?.history === "none" ? null : snapshotOf(state);
    set({
      draft: {
        ...state.draft,
        elements: state.draft.elements.map((e) =>
          moving.has(e.id) && !e.locked
            ? { ...e, xMm: roundMm(e.xMm + dxMm), yMm: roundMm(e.yMm + dyMm) }
            : e,
        ),
        updatedAt: Date.now(),
      },
    });
    record(prev, opts ?? { coalesceKey: `move:${state.selection.join(",")}` });
  },

  duplicateSelection() {
    const state = get();
    if (!state.draft || state.selection.length === 0) return;
    const selected = state.draft.elements.filter((e) => state.selection.includes(e.id));
    const clones = selected.map((el) => ({
      ...structuredClone(el),
      id: newId(el.type),
      name: `${el.name} copy`,
      xMm: roundMm(el.xMm + 2),
      yMm: roundMm(el.yMm + 2),
    }));
    const prev = snapshotOf(state);
    set({
      draft: {
        ...state.draft,
        elements: [...state.draft.elements, ...clones],
        updatedAt: Date.now(),
      },
      selection: clones.map((c) => c.id),
    });
    record(prev);
  },

  copySelection() {
    const state = get();
    if (!state.draft) return;
    set({
      clipboard: state.draft.elements
        .filter((e) => state.selection.includes(e.id))
        .map((e) => structuredClone(e)),
    });
  },

  pasteClipboard() {
    const state = get();
    if (!state.draft || state.clipboard.length === 0) return;
    const clones = state.clipboard.map((el) => ({
      ...structuredClone(el),
      id: newId(el.type),
      xMm: roundMm(el.xMm + 2),
      yMm: roundMm(el.yMm + 2),
    }));
    const prev = snapshotOf(state);
    set({
      draft: {
        ...state.draft,
        elements: [...state.draft.elements, ...clones],
        updatedAt: Date.now(),
      },
      selection: clones.map((c) => c.id),
    });
    record(prev);
  },

  bringForward() {
    const state = get();
    if (!state.draft) return;
    const prev = snapshotOf(state);
    set({
      draft: {
        ...state.draft,
        elements: reorder(state.draft.elements, state.selection, (i, max) =>
          Math.min(i + 1, max),
        ),
        updatedAt: Date.now(),
      },
    });
    record(prev);
  },

  sendBackward() {
    const state = get();
    if (!state.draft) return;
    const prev = snapshotOf(state);
    set({
      draft: {
        ...state.draft,
        elements: reorder(state.draft.elements, state.selection, (i) => i - 1),
        updatedAt: Date.now(),
      },
    });
    record(prev);
  },

  bringToFront() {
    const state = get();
    if (!state.draft) return;
    const prev = snapshotOf(state);
    const selected = state.draft.elements.filter((e) => state.selection.includes(e.id));
    const rest = state.draft.elements.filter((e) => !state.selection.includes(e.id));
    set({
      draft: { ...state.draft, elements: [...rest, ...selected], updatedAt: Date.now() },
    });
    record(prev);
  },

  sendToBack() {
    const state = get();
    if (!state.draft) return;
    const prev = snapshotOf(state);
    const selected = state.draft.elements.filter((e) => state.selection.includes(e.id));
    const rest = state.draft.elements.filter((e) => !state.selection.includes(e.id));
    set({
      draft: { ...state.draft, elements: [...selected, ...rest], updatedAt: Date.now() },
    });
    record(prev);
  },

  alignSelection(mode) {
    const state = get();
    const template = state.draft;
    if (!template) return;
    const selected = template.elements.filter(
      (e) => state.selection.includes(e.id) && !e.locked,
    );
    if (selected.length < 2) return;
    const bounds = selected.reduce(
      (acc, e) => ({
        left: Math.min(acc.left, e.xMm),
        top: Math.min(acc.top, e.yMm),
        right: Math.max(acc.right, e.xMm + e.widthMm),
        bottom: Math.max(acc.bottom, e.yMm + e.heightMm),
      }),
      { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity },
    );
    const targets = selected.map((e) => {
      const box: ElementGeometry = { ...e };
      if (mode === "left") box.xMm = bounds.left;
      else if (mode === "right") box.xMm = bounds.right - e.widthMm;
      else if (mode === "top") box.yMm = bounds.top;
      else if (mode === "bottom") box.yMm = bounds.bottom - e.heightMm;
      else if (mode === "centerH") box.xMm = (bounds.left + bounds.right) / 2 - e.widthMm / 2;
      else box.yMm = (bounds.top + bounds.bottom) / 2 - e.heightMm / 2;
      return { id: e.id, box: sanitiseBox(box, template) };
    });
    const prev = snapshotOf(state);
    set({
      draft: {
        ...template,
        elements: template.elements.map((e) => {
          const t = targets.find((x) => x.id === e.id);
          return t ? { ...e, ...t.box } : e;
        }),
        updatedAt: Date.now(),
      },
    });
    record(prev);
  },

  distributeSelection(axis) {
    const state = get();
    const template = state.draft;
    if (!template) return;
    const selected = template.elements.filter(
      (e) => state.selection.includes(e.id) && !e.locked,
    );
    if (selected.length < 3) return;
    const sorted = [...selected].sort((a, b) =>
      axis === "h" ? a.xMm - b.xMm : a.yMm - b.yMm,
    );
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    const span =
      axis === "h"
        ? last.xMm + last.widthMm - first.xMm
        : last.yMm + last.heightMm - first.yMm;
    const used = sorted.reduce(
      (sum, e) => sum + (axis === "h" ? e.widthMm : e.heightMm),
      0,
    );
    const gap = (span - used) / (sorted.length - 1);
    let cursor = axis === "h" ? first.xMm : first.yMm;
    const targets = sorted.map((e) => {
      const box: ElementGeometry = { ...e };
      if (axis === "h") box.xMm = cursor;
      else box.yMm = cursor;
      cursor += (axis === "h" ? e.widthMm : e.heightMm) + gap;
      return { id: e.id, box: sanitiseBox(box, template) };
    });
    const prev = snapshotOf(state);
    set({
      draft: {
        ...template,
        elements: template.elements.map((e) => {
          const t = targets.find((x) => x.id === e.id);
          return t ? { ...e, ...t.box } : e;
        }),
        updatedAt: Date.now(),
      },
    });
    record(prev);
  },

  beginGesture() {
    const state = get();
    gestureBase = state.draft ? snapshotOf(state) : null;
    lastCoalesce = null;
  },

  commitGesture() {
    const state = get();
    if (!gestureBase) return;
    // A click, or a drag that ends where it began, is not an edit: no undo
    // step, no "unsaved". Timestamps don't count as content.
    const content = (t: LabelTemplate | null) => {
      if (!t) return "";
      const { updatedAt: _updated, ...rest } = t;
      return JSON.stringify(rest);
    };
    if (content(state.draft) === content(gestureBase.draft)) {
      gestureBase = null;
      return;
    }
    state.past.push(gestureBase);
    if (state.past.length > HISTORY_LIMIT) state.past.shift();
    state.future.length = 0;
    gestureBase = null;
    set({ past: [...state.past], future: [], saveStatus: "unsaved" });
  },

  abortGesture() {
    if (!gestureBase) return;
    const base = gestureBase;
    gestureBase = null;
    set({
      draft: base.draft,
      selection: base.selection,
      guides: [],
    });
  },

  undo() {
    const state = get();
    const prev = state.past[state.past.length - 1];
    if (!state.draft || !prev) return;
    const current = snapshotOf(state);
    state.past.pop();
    state.future.push(current);
    lastCoalesce = null;
    set({
      draft: prev.draft,
      selection: prev.selection,
      past: [...state.past],
      future: [...state.future],
      saveStatus: "unsaved",
    });
  },

  redo() {
    const state = get();
    const next = state.future[state.future.length - 1];
    if (!state.draft || !next) return;
    const current = snapshotOf(state);
    state.future.pop();
    state.past.push(current);
    lastCoalesce = null;
    set({
      draft: next.draft,
      selection: next.selection,
      past: [...state.past],
      future: [...state.future],
      saveStatus: "unsaved",
    });
  },

  canUndo() {
    return get().past.length > 0;
  },

  canRedo() {
    return get().future.length > 0;
  },

  setZoom(zoom) {
    set({ zoom: clamp(zoom, 0.1, 8) });
  },

  setGuides(guides) {
    set({ guides });
  },

  setEditingText(id) {
    set({ editingTextId: id });
  },

  setSaveStatus(status) {
    set({ saveStatus: status });
  },
  });
});
