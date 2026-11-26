import { describe, expect, it } from "vitest";
import { decodeSettings } from "@/storage";
import { defaultSettings, normaliseScan } from "./settings";

const scanner = (prefix = "", suffix = "") => ({ scannerPrefix: prefix, scannerSuffix: suffix });

describe("normaliseScan", () => {
  it("trims whitespace and passes plain entries through", () => {
    expect(normaliseScan("  BRK-100-BLK \n", scanner())).toBe("BRK-100-BLK");
  });

  it("strips a configured prefix and suffix once each", () => {
    expect(normaliseScan("*BRK-100*", scanner("*", "*"))).toBe("BRK-100");
    expect(normaliseScan("]C1ABC", scanner("]C1"))).toBe("ABC");
  });

  it("leaves typed entries without the wrapper unchanged", () => {
    expect(normaliseScan("BRK-100", scanner("*", "*"))).toBe("BRK-100");
  });
});

describe("settings compatibility", () => {
  it("reads settings saved before the scanner options existed instead of resetting them", () => {
    const { scannerTabSubmits: _t, scannerPrefix: _p, scannerSuffix: _s, ...old } = {
      ...defaultSettings(),
      showPrintPreviewBeforePrint: false,
      rememberQuantity: true,
    };
    const decoded = decodeSettings(old);
    expect(decoded.showPrintPreviewBeforePrint).toBe(false);
    expect(decoded.rememberQuantity).toBe(true);
    expect(decoded.scannerTabSubmits).toBe(true);
    expect(decoded.scannerPrefix).toBe("");
  });
});
