export type BarcodeErrorCode = "invalid-value" | "unsupported";

export class BarcodeError extends Error {
  readonly code: BarcodeErrorCode;

  constructor(code: BarcodeErrorCode, message: string) {
    super(message);
    this.name = "BarcodeError";
    this.code = code;
  }
}

/** A single merged bar rect in module units (integers; w/h >= 1). */
export interface BarcodeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Vertical strip (module units) reserved for the human-readable digits. */
export interface TextBand {
  yStart: number;
  yEnd: number;
}

/**
 * Rendered barcode geometry on a module grid. x grows right, y grows down.
 * Quiet-zone modules are included in widthModules; light modules produce no
 * rect. 1D symbologies use heightModules 1 with full-height bars, except
 * EAN-13 which uses a 12-unit grid: data bars are 8 units tall, guard bars 10,
 * and the bottom 2 units hold the digits (see textBand).
 */
export interface BarcodeModules {
  widthModules: number;
  heightModules: number;
  rects: BarcodeRect[];
  textBand?: TextBand;
}
