import { describe, expect, it } from "vitest";
import { BARCODE_SYMBOLOGY_LABELS, BarcodeError, encodeBarcode, encodeQr } from "@/barcode";
import { encodeCode128 } from "./code128";

describe("@/barcode barrel", () => {
  it("dispatches to the symbology encoders", () => {
    expect(encodeBarcode("code128", "ABC")).toEqual(encodeCode128("ABC"));
    expect(encodeBarcode("ean13", "590123412345").widthModules).toBe(113);
    expect(encodeBarcode("code39", "ABC").widthModules).toBeGreaterThan(0);
    expect(encodeQr("HI", "L").widthModules).toBe(25);
  });

  it("throws BarcodeError with code 'unsupported' for unknown symbologies", () => {
    try {
      encodeBarcode("pdf417" as never, "x");
      expect.unreachable("expected throw");
    } catch (e) {
      expect(e).toBeInstanceOf(BarcodeError);
      expect((e as BarcodeError).code).toBe("unsupported");
    }
  });

  it("exposes a human-readable label per symbology", () => {
    expect(BARCODE_SYMBOLOGY_LABELS).toEqual({
      code128: "Code 128",
      code39: "Code 39",
      ean13: "EAN-13",
    });
  });
});
