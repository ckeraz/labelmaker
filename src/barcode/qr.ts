import qrcode from "qrcode-generator";
import { mergeRowRuns } from "./runs";
import { BarcodeError } from "./types";
import type { BarcodeModules, BarcodeRect } from "./types";

export type QrEcc = "L" | "M" | "Q" | "H";

/**
 * Encode value as a QR code module grid. quietModules of light border are
 * included in widthModules/heightModules (default 2; callers pass the value
 * from QrCodeElement.quietModules).
 */
export function encodeQr(value: string, ecc: QrEcc, quietModules = 2): BarcodeModules {
  if (value.length === 0) {
    throw new BarcodeError("invalid-value", "QR value must not be empty");
  }
  if (ecc !== "L" && ecc !== "M" && ecc !== "Q" && ecc !== "H") {
    throw new BarcodeError("invalid-value", `Unsupported QR error correction level: ${String(ecc)}`);
  }
  if (!Number.isInteger(quietModules) || quietModules < 0) {
    throw new BarcodeError("invalid-value", `QR quietModules must be a non-negative integer, got ${String(quietModules)}`);
  }

  let qr: ReturnType<typeof qrcode>;
  try {
    qr = qrcode(0, ecc); // type 0 = smallest version that fits the payload
    qr.addData(value);
    qr.make();
  } catch {
    throw new BarcodeError("invalid-value", "QR value is too large to encode");
  }

  const count = qr.getModuleCount();
  const rects: BarcodeRect[] = [];
  for (let row = 0; row < count; row++) {
    const cells: number[] = [];
    for (let col = 0; col < count; col++) cells.push(qr.isDark(row, col) ? 1 : 0);
    for (const rect of mergeRowRuns(cells, row + quietModules)) {
      rects.push({ ...rect, x: rect.x + quietModules });
    }
  }
  return {
    widthModules: count + 2 * quietModules,
    heightModules: count + 2 * quietModules,
    rects,
  };
}
