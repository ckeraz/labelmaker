"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LabelBody } from "@/render";
import { useBindingContext } from "@/state/useBindingContext";
import { useEditor, type SnapGuide } from "@/state/editorStore";
import { useSettings } from "@/state/settingsStore";
import { SCREEN_PX_PER_MM, mmToPx, roundMm } from "@/domain/units";
import type { LabelElement } from "@/domain/template";
import { computeDragSnap, type MovableBox } from "./snap";
import {
  HANDLES,
  boxesIntersect,
  handleCursor,
  resizeBox,
  rotationFromPointer,
  unionBox,
  type Handle,
} from "./geometry";
import { RULER_OFFSET_PX, Rulers } from "./Rulers";
import { disableAutoFit, fitToScreen, isAutoFit, registerFitToScreen } from "./viewport";
import { InlineQuantityEditor, isQuantityElement } from "./InlineQuantityEditor";
import { InlineTextEditor } from "./InlineTextEditor";
import { INSERT_MIME, createInsertable, parseInsertPayload, placeAt } from "./insertables";

const HANDLE_PX = 7;

/** Text that can be edited in place (a plain check, not narrowed by isQuantityElement). */
const isEditableText = (element: LabelElement): element is Extract<LabelElement, { type: "text" }> =>
  element.type === "text" && !element.locked;
const ROTATE_GAP_PX = 16;
const SNAP_THRESHOLD_PX = 5;
const GRID_MIN_PX = 4;

type Gesture =
  | {
      kind: "move";
      pointerId: number;
      start: { xMm: number; yMm: number };
      origins: Map<string, MovableBox>;
    }
  | {
      kind: "resize";
      pointerId: number;
      handle: Handle;
      id: string;
      origin: MovableBox;
      start: { xMm: number; yMm: number };
    }
  | {
      kind: "rotate";
      pointerId: number;
      id: string;
      center: { xMm: number; yMm: number };
    }
  | { kind: "marquee"; pointerId: number; start: { xMm: number; yMm: number } }
  | {
      kind: "guide";
      pointerId: number;
      orientation: SnapGuide["orientation"];
      index: number;
    };

/**
 * The millimetre-accurate design canvas: drag, resize, rotate, snap, guides,
 * rulers, marquee select. All interaction maths is in mm; pixels exist only
 * as an on-screen projection of the same coordinate space the printer uses.
 */
export function LabelCanvas({ variant = "design" }: {
  /**
   * `design`: full editor (rulers, guides, selection, drag and drop).
   * `pack`: the label exactly as it prints; only the quantity block is
   * interactive (double-click to change the packed quantity).
   */
  variant?: "design" | "pack";
} = {}) {
  const pack = variant === "pack";
  const rulerOffset = pack ? 0 : RULER_OFFSET_PX;
  const draft = useEditor((s) => s.draft);
  const selection = useEditor((s) => s.selection);
  const editingTextId = useEditor((s) => s.editingTextId);
  const zoom = useEditor((s) => s.zoom);
  const snapGuides = useEditor((s) => s.guides);
  const [userGuides, setUserGuides] = useState<SnapGuide[]>([]);
  const [marquee, setMarquee] = useState<MovableBox | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const pointerElementRef = useRef<string | null>(null);
  const context = useBindingContext();
  const printerMargin = useSettings((s) => s.settings.printerMarginMm);

  const pxPerMm = SCREEN_PX_PER_MM * zoom;
  // The scroll container only exists once a template is open.
  const hasDraft = draft !== null;

  const toMm = useCallback(
    (e: { clientX: number; clientY: number }) => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return { xMm: 0, yMm: 0 };
      return {
        xMm: (e.clientX - rect.left) / pxPerMm,
        yMm: (e.clientY - rect.top) / pxPerMm,
      };
    },
    [pxPerMm],
  );

  /* zoom: ctrl/⌘ + wheel over the canvas, plain wheel scrolls */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      disableAutoFit();
      const state = useEditor.getState();
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      state.setZoom(state.zoom * factor);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [hasDraft]);

  const fitToScreenNow = useCallback(() => {
    const el = containerRef.current;
    const template = useEditor.getState().draft;
    if (!el || !template) return;
    // Leave room for the ruler, the my-8 wrapper margin and some breathing space.
    const availW = el.clientWidth - rulerOffset - 56;
    const availH = el.clientHeight - rulerOffset - 64 - 24;
    if (availW <= 0 || availH <= 0) return;
    const z = Math.min(availW / mmToPx(template.widthMm), availH / mmToPx(template.heightMm));
    useEditor.getState().setZoom(z);
  }, [rulerOffset]);

  useEffect(() => registerFitToScreen(fitToScreenNow), [fitToScreenNow]);

  /* a newly opened template always starts fitted */
  useEffect(() => {
    fitToScreen();
  }, [draft?.id]);

  /* label resized: refit unless the user has zoomed by hand */
  useEffect(() => {
    if (isAutoFit()) fitToScreenNow();
  }, [draft?.widthMm, draft?.heightMm, fitToScreenNow]);

  /* window / panel resized: same rule */
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (isAutoFit()) fitToScreenNow();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fitToScreenNow, hasDraft]);

  const elementBox = useCallback(
    (el: LabelElement): MovableBox => ({
      xMm: el.xMm,
      yMm: el.yMm,
      widthMm: el.widthMm,
      heightMm: el.heightMm,
    }),
    [],
  );

  const selectedElements = useMemo(() => {
    if (!draft) return [];
    return draft.elements.filter((e) => selection.includes(e.id));
  }, [draft, selection]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (pack) return; // nothing to select or move in pack mode
    const target = e.target as Element;
    const handle = (target as HTMLElement).dataset?.handle as Handle | "rotate" | undefined;
    const elId = (target as HTMLElement).dataset?.el;
    pointerElementRef.current = elId ?? null;
    const guideOrientation = (target as HTMLElement).dataset?.guide as
      | SnapGuide["orientation"]
      | undefined;
    const state = useEditor.getState();
    const template = state.draft;
    if (!template) return;
    const point = toMm(e);

    if (handle && state.selection.length === 1) {
      const element = template.elements.find((el) => el.id === state.selection[0]);
      if (!element || element.locked) return;
      svgRef.current?.setPointerCapture(e.pointerId);
      state.beginGesture();
      gestureRef.current =
        handle === "rotate"
          ? {
              kind: "rotate",
              pointerId: e.pointerId,
              id: element.id,
              center: {
                xMm: element.xMm + element.widthMm / 2,
                yMm: element.yMm + element.heightMm / 2,
              },
            }
          : {
              kind: "resize",
              pointerId: e.pointerId,
              handle,
              id: element.id,
              origin: elementBox(element),
              start: point,
            };
      return;
    }

    if (guideOrientation && "guideIndex" in (target as HTMLElement).dataset) {
      const index = Number((target as HTMLElement).dataset.guideIndex);
      svgRef.current?.setPointerCapture(e.pointerId);
      gestureRef.current = {
        kind: "guide",
        pointerId: e.pointerId,
        orientation: guideOrientation,
        index,
      };
      return;
    }

    if (elId) {
      const element = template.elements.find((el) => el.id === elId);
      if (!element) return;
      const alreadySelected = state.selection.includes(elId);
      if (e.shiftKey) {
        state.toggleSelected(elId);
        return;
      }
      if (!alreadySelected) state.setSelection([elId]);
      const movingIds = alreadySelected ? state.selection : [elId];
      const origins = new Map<string, MovableBox>();
      for (const el of template.elements) {
        if (movingIds.includes(el.id) && !el.locked) origins.set(el.id, elementBox(el));
      }
      if (origins.size === 0) return;
      svgRef.current?.setPointerCapture(e.pointerId);
      state.beginGesture();
      gestureRef.current = {
        kind: "move",
        pointerId: e.pointerId,
        start: point,
        origins,
      };
      return;
    }

    // empty canvas → marquee
    if (!e.shiftKey) state.setSelection([]);
    svgRef.current?.setPointerCapture(e.pointerId);
    gestureRef.current = { kind: "marquee", pointerId: e.pointerId, start: point };
    setMarquee({ xMm: point.xMm, yMm: point.yMm, widthMm: 0, heightMm: 0 });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const gesture = gestureRef.current;
    const state = useEditor.getState();
    const template = state.draft;
    if (!gesture || !template || gesture.pointerId !== e.pointerId) return;
    const point = toMm(e);

    if (gesture.kind === "move") {
      const thresholdMm = SNAP_THRESHOLD_PX / pxPerMm;
      const moving = [...gesture.origins.values()];
      const others = template.elements
        .filter((el) => !gesture.origins.has(el.id))
        .map(elementBox);
      const snap = computeDragSnap({
        moving,
        others,
        label: { widthMm: template.widthMm, heightMm: template.heightMm },
        proposedDxMm: point.xMm - gesture.start.xMm,
        proposedDyMm: point.yMm - gesture.start.yMm,
        settings: {
          gridSizeMm: template.gridSizeMm,
          snapToGrid: template.snapToGrid,
          snapToElements: template.snapToElements,
          thresholdMm,
        },
        userGuides,
      });
      for (const [id, origin] of gesture.origins) {
        state.updateElementGeometry(
          id,
          {
            xMm: roundMm(origin.xMm + snap.dxMm),
            yMm: roundMm(origin.yMm + snap.dyMm),
          },
          { history: "none" },
        );
      }
      state.setGuides(snap.guides);
    } else if (gesture.kind === "resize") {
      const element = template.elements.find((el) => el.id === gesture.id);
      if (!element) return;
      const box = resizeBox(
        gesture.origin,
        gesture.handle,
        point.xMm - gesture.start.xMm,
        point.yMm - gesture.start.yMm,
        e.shiftKey,
      );
      state.updateElementGeometry(
        gesture.id,
        {
          xMm: roundMm(box.xMm),
          yMm: roundMm(box.yMm),
          widthMm: roundMm(box.widthMm),
          heightMm: roundMm(box.heightMm),
        },
        { history: "none" },
      );
    } else if (gesture.kind === "rotate") {
      const angle = rotationFromPointer(gesture.center, point, e.shiftKey ? 15 : null);
      state.updateElementGeometry(gesture.id, { rotationDeg: roundMm(angle, 1) }, {
        history: "none",
      });
    } else if (gesture.kind === "marquee") {
      const rect: MovableBox = {
        xMm: Math.min(gesture.start.xMm, point.xMm),
        yMm: Math.min(gesture.start.yMm, point.yMm),
        widthMm: Math.abs(point.xMm - gesture.start.xMm),
        heightMm: Math.abs(point.yMm - gesture.start.yMm),
      };
      setMarquee(rect);
      state.setSelection(
        template.elements.filter((el) => boxesIntersect(rect, elementBox(el))).map((el) => el.id),
      );
    } else if (gesture.kind === "guide") {
      const positionMm =
        gesture.orientation === "vertical" ? point.xMm : point.yMm;
      setUserGuides((guides) => {
        const next = [...guides];
        next[gesture.index] = { orientation: gesture.orientation, positionMm: roundMm(positionMm) };
        return next;
      });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;
    const state = useEditor.getState();
    if (gesture.kind === "move" || gesture.kind === "resize" || gesture.kind === "rotate") {
      state.commitGesture();
      state.setGuides([]);
    }
    if (gesture.kind === "marquee") setMarquee(null);
    if (gesture.kind === "guide") {
      // Dropping a guide onto its ruler removes it.
      const point = toMm(e);
      const positionMm = gesture.orientation === "vertical" ? point.xMm : point.yMm;
      if (positionMm < 0) {
        setUserGuides((guides) => guides.filter((_, i) => i !== gesture.index));
      }
    }
    gestureRef.current = null;
    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* capture already released */
    }
  };

  if (!draft) {
    return (
      <div className="canvas-surface flex flex-1 items-center justify-center text-sm text-[var(--color-ink-faint)]">
        Open a template from the library to start designing.
      </div>
    );
  }

  const widthMm = draft.widthMm;
  const heightMm = draft.heightMm;
  const widthPx = widthMm * pxPerMm;
  const heightPx = heightMm * pxPerMm;
  const handleSizeMm = HANDLE_PX / pxPerMm;
  const rotateGapMm = ROTATE_GAP_PX / pxPerMm;
  const gridSizePx = draft.gridSizeMm * pxPerMm;
  const gridVisible = draft.snapToGrid && gridSizePx >= GRID_MIN_PX;
  const editingElement = draft.elements.find((element) => element.id === editingTextId);
  // Quantity blocks edit job data; other text edits the template content.
  const editingKind = !editingElement
    ? null
    : isQuantityElement(editingElement)
      ? "quantity"
      : !pack && isEditableText(editingElement)
        ? "text"
        : null;
  const showChrome = !pack;

  return (
    <div
      ref={containerRef}
      className={`canvas-surface relative min-h-0 flex-1 overflow-auto ${pack ? "is-pack" : ""}`}
      onDragOver={(e) => {
        if (pack || !e.dataTransfer.types.includes(INSERT_MIME)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(e) => {
        if (pack) return;
        const payload = parseInsertPayload(e.dataTransfer.getData(INSERT_MIME));
        if (!payload) return;
        e.preventDefault();
        const point = toMm(e);
        useEditor.getState().addElement(
          placeAt(createInsertable(payload), point, { widthMm, heightMm }),
          { select: true },
        );
      }}
    >
      <div
        className={`relative mx-auto ${pack ? "my-10" : "my-8"}`}
        style={{
          width: widthPx + rulerOffset,
          height: heightPx + rulerOffset,
        }}
      >
        {showChrome ? <Rulers
          widthMm={widthMm}
          heightMm={heightMm}
          zoom={zoom}
          onAddGuide={(orientation, positionMm) =>
            setUserGuides((guides) => [...guides, { orientation, positionMm: roundMm(positionMm) }])
          }
        /> : null}
        <div
          className="absolute label-shadow"
          style={{ left: rulerOffset, top: rulerOffset }}
        >
          <svg
            ref={svgRef}
            width={widthPx}
            height={heightPx}
            viewBox={`0 0 ${widthMm} ${heightMm}`}
            className="block touch-none select-none bg-white"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={(e) => {
              // Drag capture can retarget the eventual double-click to the SVG.
              const elId = (e.target as Element).closest("[data-el]")?.getAttribute("data-el")
                ?? pointerElementRef.current;
              const element = draft.elements.find((item) => item.id === elId);
              if (element && pack && !isQuantityElement(element)) return;
              if (element) {
                e.preventDefault();
                const elId = element.id;
                if (!pack) useEditor.getState().setSelection([elId]);
                if (element.type === "text" && !element.locked) useEditor.getState().setEditingText(elId);
              }
            }}
          >
            {/* print + safe area overlays */}
            {showChrome && gridVisible ? (
              <g opacity={0.14} pointerEvents="none">
                {Array.from({ length: Math.ceil(widthMm / draft.gridSizeMm) }, (_, i) => (
                  <line
                    key={`v${i}`}
                    x1={(i + 1) * draft.gridSizeMm}
                    x2={(i + 1) * draft.gridSizeMm}
                    y1={0}
                    y2={heightMm}
                    stroke="#4b5563"
                    strokeWidth={0.08}
                  />
                ))}
                {Array.from({ length: Math.ceil(heightMm / draft.gridSizeMm) }, (_, i) => (
                  <line
                    key={`h${i}`}
                    x1={0}
                    x2={widthMm}
                    y1={(i + 1) * draft.gridSizeMm}
                    y2={(i + 1) * draft.gridSizeMm}
                    stroke="#4b5563"
                    strokeWidth={0.08}
                  />
                ))}
              </g>
            ) : null}

            <LabelBody template={draft} context={context} mode={pack ? "print" : "editor"} />

            {/* hit targets, painted in element z-order so topmost wins */}
            {draft.elements.map((element) => (
              <rect
                key={`hit-${element.id}`}
                data-el={element.id}
                x={element.xMm}
                y={element.yMm}
                width={Math.max(element.widthMm, 0.8)}
                height={Math.max(element.heightMm, 0.8)}
                transform={
                  element.rotationDeg
                    ? `rotate(${element.rotationDeg} ${element.xMm + element.widthMm / 2} ${element.yMm + element.heightMm / 2})`
                    : undefined
                }
                fill="transparent"
                style={{
                  cursor: pack
                    ? isQuantityElement(element) ? "pointer" : "default"
                    : element.locked ? "not-allowed" : "move",
                }}
              >
                {isQuantityElement(element) ? (
                  <title>Double-click to edit packed quantity</title>
                ) : isEditableText(element) ? (
                  <title>Double-click to edit text</title>
                ) : null}
              </rect>
            ))}

            {/* safe area (margins) + printable area */}
            {showChrome ? <rect
              x={draft.marginMm.left}
              y={draft.marginMm.top}
              width={Math.max(0, widthMm - draft.marginMm.left - draft.marginMm.right)}
              height={Math.max(0, heightMm - draft.marginMm.top - draft.marginMm.bottom)}
              fill="none"
              stroke="#18776f"
              strokeWidth={0.15}
              strokeDasharray="1 0.6"
              opacity={0.5}
              pointerEvents="none"
            /> : null}
            {showChrome && (printerMargin.top || printerMargin.right || printerMargin.bottom || printerMargin.left ? (
              <rect
                x={printerMargin.left}
                y={printerMargin.top}
                width={Math.max(0, widthMm - printerMargin.left - printerMargin.right)}
                height={Math.max(0, heightMm - printerMargin.top - printerMargin.bottom)}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={0.15}
                strokeDasharray="0.5 0.5"
                opacity={0.6}
                pointerEvents="none"
              />
            ) : null)}

            {/* transient snap guides */}
            {snapGuides.map((guide, index) => (
              <line
                key={`sg${index}`}
                x1={guide.orientation === "vertical" ? guide.positionMm : 0}
                x2={guide.orientation === "vertical" ? guide.positionMm : widthMm}
                y1={guide.orientation === "horizontal" ? guide.positionMm : 0}
                y2={guide.orientation === "horizontal" ? guide.positionMm : heightMm}
                stroke="#f472b6"
                strokeWidth={0.12}
                pointerEvents="none"
              />
            ))}

            {/* selection + resize handles */}
            {showChrome && selectedElements.map((element) => (
              <g
                key={`sel-${element.id}`}
                transform={
                  element.rotationDeg
                    ? `rotate(${element.rotationDeg} ${element.xMm + element.widthMm / 2} ${element.yMm + element.heightMm / 2})`
                    : undefined
                }
                pointerEvents="none"
              >
                <rect
                  x={element.xMm}
                  y={element.yMm}
                  width={element.widthMm}
                  height={element.heightMm}
                  fill="none"
                  stroke="#18776f"
                  strokeWidth={0.2}
                />
                {selectedElements.length === 1 && !element.locked
                  ? HANDLES.map((handle) => {
                      const cx =
                        handle.includes("w")
                          ? element.xMm
                          : handle.includes("e")
                            ? element.xMm + element.widthMm
                            : element.xMm + element.widthMm / 2;
                      const cy =
                        handle.includes("n")
                          ? element.yMm
                          : handle.includes("s")
                            ? element.yMm + element.heightMm
                            : element.yMm + element.heightMm / 2;
                      return (
                        <rect
                          key={handle}
                          data-handle={handle}
                          x={cx - handleSizeMm / 2}
                          y={cy - handleSizeMm / 2}
                          width={handleSizeMm}
                          height={handleSizeMm}
                          fill="#ffffff"
                          stroke="#18776f"
                          strokeWidth={0.18}
                          style={{ cursor: handleCursor[handle], pointerEvents: "all" }}
                        />
                      );
                    })
                  : null}
                {selectedElements.length === 1 && !element.locked ? (
                  <g>
                    <line
                      x1={element.xMm + element.widthMm / 2}
                      x2={element.xMm + element.widthMm / 2}
                      y1={element.yMm}
                      y2={element.yMm - rotateGapMm}
                      stroke="#18776f"
                      strokeWidth={0.18}
                    />
                    <circle
                      data-handle="rotate"
                      cx={element.xMm + element.widthMm / 2}
                      cy={element.yMm - rotateGapMm - handleSizeMm / 2}
                      r={handleSizeMm * 0.75}
                      fill="#ffffff"
                      stroke="#18776f"
                      strokeWidth={0.18}
                      style={{ cursor: "grab", pointerEvents: "all" }}
                    />
                  </g>
                ) : null}
              </g>
            ))}
            {selectedElements.length > 1 ? (
              <rect
                {...(() => {
                  const box = unionBox(selectedElements.map(elementBox));
                  return {
                    x: box.xMm,
                    y: box.yMm,
                    width: box.widthMm,
                    height: box.heightMm,
                  };
                })()}
                fill="none"
                stroke="#18776f"
                strokeWidth={0.15}
                strokeDasharray="1 0.5"
                pointerEvents="none"
              />
            ) : null}

            {/* user guides (draggable) */}
            {showChrome && userGuides.map((guide, index) => (
              <g key={`ug${index}`}>
                <line
                  data-guide={guide.orientation}
                  data-guide-index={index}
                  x1={guide.orientation === "vertical" ? guide.positionMm : 0}
                  x2={guide.orientation === "vertical" ? guide.positionMm : widthMm}
                  y1={guide.orientation === "horizontal" ? guide.positionMm : 0}
                  y2={guide.orientation === "horizontal" ? guide.positionMm : heightMm}
                  stroke="#22d3ee"
                  strokeWidth={0.12}
                  style={{ cursor: guide.orientation === "vertical" ? "ew-resize" : "ns-resize" }}
                />
                {/* fat invisible hit strip for grabbing the guide */}
                <line
                  data-guide={guide.orientation}
                  data-guide-index={index}
                  x1={guide.orientation === "vertical" ? guide.positionMm : 0}
                  x2={guide.orientation === "vertical" ? guide.positionMm : widthMm}
                  y1={guide.orientation === "horizontal" ? guide.positionMm : 0}
                  y2={guide.orientation === "horizontal" ? guide.positionMm : heightMm}
                  stroke="transparent"
                  strokeWidth={1.2}
                  style={{ cursor: guide.orientation === "vertical" ? "ew-resize" : "ns-resize" }}
                />
              </g>
            ))}

            {marquee ? (
              <rect
                x={marquee.xMm}
                y={marquee.yMm}
                width={marquee.widthMm}
                height={marquee.heightMm}
                fill="#18776f"
                fillOpacity={0.12}
                stroke="#18776f"
                strokeWidth={0.12}
                pointerEvents="none"
              />
            ) : null}
          </svg>
          {editingElement?.type === "text" && editingKind === "quantity" ? (
            <InlineQuantityEditor
              key={editingElement.id}
              element={editingElement}
              pxPerMm={pxPerMm}
            />
          ) : editingElement?.type === "text" && editingKind === "text" ? (
            <InlineTextEditor
              key={editingElement.id}
              element={editingElement}
              pxPerMm={pxPerMm}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
