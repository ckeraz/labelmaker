/**
 * Physical unit conversions for label design.
 *
 * Canonical coordinate system: millimetres (mm). Every layout measurement in
 * the application (element positions, sizes, margins, label dimensions) is
 * expressed in mm. Pixels are only ever an on-screen rendering artefact;
 * points (pt) are used for typography only (1 pt = 1/72 in).
 */
export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;
export const PT_PER_MM = PT_PER_INCH / MM_PER_INCH;
export const MM_PER_PT = MM_PER_INCH / PT_PER_INCH;

export const SCREEN_PX_PER_MM = 96 / MM_PER_INCH; // CSS px per mm

export function mmToPt(mm: number): number {
  return mm * PT_PER_MM;
}

export function ptToMm(pt: number): number {
  return pt * MM_PER_PT;
}

export function mmToPx(mm: number, zoom = 1): number {
  return mm * SCREEN_PX_PER_MM * zoom;
}

export function pxToMm(px: number, zoom = 1): number {
  return px / (SCREEN_PX_PER_MM * zoom);
}

/** Round a mm value to a sane precision for storage/serialization. */
export function roundMm(mm: number, decimals = 3): number {
  const f = 10 ** decimals;
  return Math.round(mm * f) / f;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export interface LabelPreset {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
}

/** Common industrial label sizes (≈40–110 mm and a 4×6 in shipping size). */
export const LABEL_PRESETS: readonly LabelPreset[] = [
  { id: "40x30", name: "40 × 30 mm", widthMm: 40, heightMm: 30 },
  { id: "50x30", name: "50 × 30 mm", widthMm: 50, heightMm: 30 },
  { id: "50x50", name: "50 × 50 mm", widthMm: 50, heightMm: 50 },
  { id: "60x40", name: "60 × 40 mm", widthMm: 60, heightMm: 40 },
  { id: "62x29", name: "62 × 29 mm", widthMm: 62, heightMm: 29 },
  { id: "62x50", name: "62 × 50 mm", widthMm: 62, heightMm: 50 },
  { id: "62x100", name: "62 × 100 mm", widthMm: 62, heightMm: 100 },
  { id: "80x50", name: "80 × 50 mm", widthMm: 80, heightMm: 50 },
  { id: "90x40", name: "90 × 40 mm", widthMm: 90, heightMm: 40 },
  { id: "100x50", name: "100 × 50 mm", widthMm: 100, heightMm: 50 },
  { id: "100x100", name: "100 × 100 mm", widthMm: 100, heightMm: 100 },
  { id: "102x152", name: "102 × 152 mm", widthMm: 102, heightMm: 152 },
  { id: "110x50", name: "110 × 50 mm", widthMm: 110, heightMm: 50 },
];

export function findLabelPreset(widthMm: number, heightMm: number): LabelPreset | undefined {
  return LABEL_PRESETS.find((p) => p.widthMm === widthMm && p.heightMm === heightMm);
}

export type LabelOrientation = "portrait" | "landscape";

export function orientationOf(widthMm: number, heightMm: number): LabelOrientation {
  return widthMm >= heightMm ? "landscape" : "portrait";
}
