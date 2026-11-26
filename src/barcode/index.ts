import type { BarcodeSymbology } from "@/domain/template";
import { encodeCode128 } from "./code128";
import { encodeCode39 } from "./code39";
import { encodeEan13 } from "./ean13";
import { BarcodeError } from "./types";
import type { BarcodeModules } from "./types";

export { BarcodeError } from "./types";
export type { BarcodeErrorCode, BarcodeModules, BarcodeRect, TextBand } from "./types";
export { encodeQr } from "./qr";
export type { QrEcc } from "./qr";

export const BARCODE_SYMBOLOGY_LABELS: Readonly<Record<BarcodeSymbology, string>> = {
  code128: "Code 128",
  code39: "Code 39",
  ean13: "EAN-13",
};

/** Scannability minima; a requested quiet zone never goes below these. */
const QUIET_ZONE_MINIMA: Readonly<Record<BarcodeSymbology, { left: number; right: number }>> = {
  code128: { left: 10, right: 10 },
  code39: { left: 10, right: 10 },
  ean13: { left: 11, right: 7 },
};

/**
 * Encode `value` as a 1D barcode module grid. Quiet zones of at least the
 * symbology minimum are baked in; `quietZoneModules` pads both sides further
 * when the label requests more clear space.
 */
export function encodeBarcode(
  symbology: BarcodeSymbology,
  value: string,
  quietZoneModules?: number,
): BarcodeModules {
  const modules = encode(symbology, value);
  if (quietZoneModules === undefined) return modules;
  if (!Number.isInteger(quietZoneModules) || quietZoneModules < 0) {
    throw new BarcodeError(
      "invalid-value",
      `quietZoneModules must be a non-negative integer, got ${String(quietZoneModules)}`,
    );
  }
  const minima = QUIET_ZONE_MINIMA[symbology];
  const padLeft = Math.max(0, quietZoneModules - minima.left);
  const padRight = Math.max(0, quietZoneModules - minima.right);
  if (padLeft === 0 && padRight === 0) return modules;
  return {
    ...modules,
    widthModules: modules.widthModules + padLeft + padRight,
    rects: modules.rects.map((rect) => ({ ...rect, x: rect.x + padLeft })),
  };
}

function encode(symbology: BarcodeSymbology, value: string): BarcodeModules {
  switch (symbology) {
    case "code128":
      return encodeCode128(value);
    case "code39":
      return encodeCode39(value);
    case "ean13":
      return encodeEan13(value);
    default:
      throw new BarcodeError("unsupported", `Unsupported barcode symbology: ${String(symbology)}`);
  }
}
