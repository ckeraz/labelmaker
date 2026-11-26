import type { MovableBox } from "./snap";

export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export const HANDLES: readonly Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const MIN_SIZE_MM = 0.5;

/**
 * Resize `origin` by dragging `handle` by (dxMm, dyMm).
 * `aspect` (Shift) preserves the original aspect ratio from the anchor corner;
 * sizes never collapse below MIN_SIZE_MM.
 */
export function resizeBox(
  origin: MovableBox,
  handle: Handle,
  dxMm: number,
  dyMm: number,
  aspect: boolean,
): MovableBox {
  let { xMm, yMm, widthMm, heightMm } = origin;

  const west = handle === "nw" || handle === "w" || handle === "sw";
  const east = handle === "ne" || handle === "e" || handle === "se";
  const north = handle === "nw" || handle === "n" || handle === "ne";
  const south = handle === "sw" || handle === "s" || handle === "se";

  if (west) {
    xMm = origin.xMm + Math.min(dxMm, origin.widthMm - MIN_SIZE_MM);
    widthMm = origin.widthMm - (xMm - origin.xMm);
  } else if (east) {
    widthMm = Math.max(MIN_SIZE_MM, origin.widthMm + dxMm);
  }
  if (north) {
    yMm = origin.yMm + Math.min(dyMm, origin.heightMm - MIN_SIZE_MM);
    heightMm = origin.heightMm - (yMm - origin.yMm);
  } else if (south) {
    heightMm = Math.max(MIN_SIZE_MM, origin.heightMm + dyMm);
  }

  if (aspect) {
    const ratio = origin.widthMm / Math.max(origin.heightMm, MIN_SIZE_MM);
    const touchesX = west || east;
    const touchesY = north || south;
    if (touchesX && !touchesY) {
      const newHeight = widthMm / ratio;
      heightMm = newHeight;
      yMm = origin.yMm + origin.heightMm / 2 - newHeight / 2;
    } else if (touchesY && !touchesX) {
      const newWidth = heightMm * ratio;
      widthMm = newWidth;
      xMm = origin.xMm + origin.widthMm / 2 - newWidth / 2;
    } else if (touchesX && touchesY) {
      // Anchor is the corner opposite the dragged handle.
      const scale = Math.max(widthMm / origin.widthMm, heightMm / origin.heightMm);
      widthMm = Math.max(MIN_SIZE_MM, origin.widthMm * scale);
      heightMm = Math.max(MIN_SIZE_MM, origin.heightMm * scale);
      if (west) xMm = origin.xMm + origin.widthMm - widthMm;
      if (north) yMm = origin.yMm + origin.heightMm - heightMm;
    }
  }

  return { xMm, yMm, widthMm, heightMm };
}

/** Rotation angle (degrees, SVG convention) from element centre to pointer. */
export function rotationFromPointer(
  center: { xMm: number; yMm: number },
  pointer: { xMm: number; yMm: number },
  snapStepDeg: number | null,
): number {
  const raw = (Math.atan2(pointer.yMm - center.yMm, pointer.xMm - center.xMm) * 180) / Math.PI + 90;
  const normalised = ((raw % 360) + 360) % 360;
  if (!snapStepDeg) return normalised;
  return ((Math.round(normalised / snapStepDeg) * snapStepDeg) % 360 + 360) % 360;
}

export function boxesIntersect(a: MovableBox, b: MovableBox): boolean {
  return (
    a.xMm < b.xMm + b.widthMm &&
    a.xMm + a.widthMm > b.xMm &&
    a.yMm < b.yMm + b.heightMm &&
    a.yMm + a.heightMm > b.yMm
  );
}

export function unionBox(boxes: MovableBox[]): MovableBox {
  const left = Math.min(...boxes.map((b) => b.xMm));
  const top = Math.min(...boxes.map((b) => b.yMm));
  const right = Math.max(...boxes.map((b) => b.xMm + b.widthMm));
  const bottom = Math.max(...boxes.map((b) => b.yMm + b.heightMm));
  return { xMm: left, yMm: top, widthMm: right - left, heightMm: bottom - top };
}

export const handleCursor: Record<Handle, string> = {
  nw: "nwse-resize",
  n: "ns-resize",
  ne: "nesw-resize",
  e: "ew-resize",
  se: "nwse-resize",
  s: "ns-resize",
  sw: "nesw-resize",
  w: "ew-resize",
};
