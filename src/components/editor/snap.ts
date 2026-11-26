import type { SnapGuide } from "@/state/editorStore";

export interface MovableBox {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface SnapSettings {
  gridSizeMm: number;
  snapToGrid: boolean;
  snapToElements: boolean;
  thresholdMm: number;
}

export interface SnapResult {
  dxMm: number;
  dyMm: number;
  guides: SnapGuide[];
}

interface AxisCandidates {
  positions: number[];
  guideOrientation: SnapGuide["orientation"];
}

const edgePositions = (box: MovableBox, axis: "x" | "y"): number[] => {
  const start = axis === "x" ? box.xMm : box.yMm;
  const size = axis === "x" ? box.widthMm : box.heightMm;
  return [start, start + size / 2, start + size];
};

const collectCandidates = (
  axis: "x" | "y",
  others: MovableBox[],
  label: { widthMm: number; heightMm: number },
  settings: SnapSettings,
  userGuides: SnapGuide[],
): AxisCandidates => {
  const positions: number[] = [];
  const size = axis === "x" ? label.widthMm : label.heightMm;
  if (settings.snapToElements) {
    for (const box of others) positions.push(...edgePositions(box, axis));
    // Label centre always guides.
    positions.push(size / 2);
    for (const guide of userGuides) {
      if (guide.orientation === (axis === "x" ? "vertical" : "horizontal")) {
        positions.push(guide.positionMm);
      }
    }
  }
  return {
    positions,
    guideOrientation: axis === "x" ? "vertical" : "horizontal",
  };
};

const nearestSnap = (
  moving: MovableBox[],
  delta: number,
  candidates: AxisCandidates,
  grid: { enabled: boolean; sizeMm: number; limitMm: number },
  axis: "x" | "y",
  threshold: number,
): { delta: number; guide?: number } => {
  let best: { delta: number; guide?: number } | null = null;
  for (const box of moving) {
    for (const edge of edgePositions(box, axis)) {
      for (const candidate of candidates.positions) {
        const adjustment = candidate - (edge + delta);
        if (Math.abs(adjustment) <= threshold && (!best || Math.abs(adjustment) < Math.abs(best.delta) - 1e-9)) {
          best = { delta: delta + adjustment, guide: candidate };
        }
      }
    }
    if (grid.enabled && grid.sizeMm > 0) {
      for (const edge of edgePositions(box, axis)) {
        const target = Math.round((edge + delta) / grid.sizeMm) * grid.sizeMm;
        if (target > -grid.sizeMm && target < grid.limitMm + grid.sizeMm) {
          const adjustment = target - (edge + delta);
          if (
            Math.abs(adjustment) <= threshold &&
            (!best || Math.abs(adjustment) < Math.abs(best.delta) - 1e-9)
          ) {
            best = { delta: delta + adjustment };
          }
        }
      }
    }
  }
  return best ?? { delta };
};

/**
 * Snaps a dragged selection against the grid, other elements, the label
 * centre and user guides, and reports the alignment guides to draw.
 * One call per pointer-move; pure and unit-testable.
 */
export function computeDragSnap(args: {
  moving: MovableBox[];
  others: MovableBox[];
  label: { widthMm: number; heightMm: number };
  proposedDxMm: number;
  proposedDyMm: number;
  settings: SnapSettings;
  userGuides?: SnapGuide[];
}): SnapResult {
  const { moving, others, label, settings } = args;
  const userGuides = args.userGuides ?? [];
  const guides: SnapGuide[] = [];

  const x = nearestSnap(
    moving,
    args.proposedDxMm,
    collectCandidates("x", others, label, settings, userGuides),
    { enabled: settings.snapToGrid, sizeMm: settings.gridSizeMm, limitMm: label.widthMm },
    "x",
    settings.thresholdMm,
  );
  const y = nearestSnap(
    moving,
    args.proposedDyMm,
    collectCandidates("y", others, label, settings, userGuides),
    { enabled: settings.snapToGrid, sizeMm: settings.gridSizeMm, limitMm: label.heightMm },
    "y",
    settings.thresholdMm,
  );

  if (x.guide !== undefined) {
    guides.push({ orientation: "vertical", positionMm: x.guide });
  }
  if (y.guide !== undefined) {
    guides.push({ orientation: "horizontal", positionMm: y.guide });
  }
  return { dxMm: x.delta, dyMm: y.delta, guides };
}

/** Grid snapping for resize gestures (edge-level, no element snapping). */
export function snapResizeValue(valueMm: number, settings: SnapSettings): number {
  if (!settings.snapToGrid || settings.gridSizeMm <= 0) return valueMm;
  return Math.round(valueMm / settings.gridSizeMm) * settings.gridSizeMm;
}
