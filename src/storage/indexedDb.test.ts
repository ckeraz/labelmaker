import { describe, expect, it } from "vitest";
import { defaultSettings } from "@/domain/settings";
import {
  decodeLastTemplateId,
  decodeRecents,
  decodeSettings,
  productKey,
  pushRecentSku,
  RECENTS_CAP,
} from "@/storage";

// These cover the IndexedDB layer's pure record-mapping logic, which is
// deliberately separated from the I/O so it runs without a real IndexedDB
// implementation (jsdom provides none). The full code path is exercised in a
// browser during final validation.

describe("decodeSettings", () => {
  it("returns the stored settings when valid", () => {
    const settings = { ...defaultSettings(), rememberQuantity: true };
    expect(decodeSettings(settings)).toEqual(settings);
  });

  it("falls back to defaults for missing or corrupt records", () => {
    expect(decodeSettings(undefined)).toEqual(defaultSettings());
    expect(decodeSettings(null)).toEqual(defaultSettings());
    expect(decodeSettings({})).toEqual(defaultSettings());
    expect(decodeSettings({ rememberQuantity: "yes" })).toEqual(defaultSettings());
  });
});

describe("decodeRecents", () => {
  it("returns [] for non-arrays", () => {
    expect(decodeRecents(undefined)).toEqual([]);
    expect(decodeRecents("nope")).toEqual([]);
  });

  it("keeps only strings", () => {
    expect(decodeRecents(["a", 42, "b", null, "c"])).toEqual(["a", "b", "c"]);
  });

  it("caps at RECENTS_CAP", () => {
    const raw = Array.from({ length: 60 }, (_, i) => `S-${i}`);
    const out = decodeRecents(raw);
    expect(out).toHaveLength(RECENTS_CAP);
    expect(out[0]).toBe("S-0");
    expect(out[RECENTS_CAP - 1]).toBe("S-49");
  });
});

describe("decodeLastTemplateId", () => {
  it("returns a string id or null", () => {
    expect(decodeLastTemplateId("t1")).toBe("t1");
    expect(decodeLastTemplateId(null)).toBeNull();
    expect(decodeLastTemplateId(undefined)).toBeNull();
    expect(decodeLastTemplateId(42)).toBeNull();
  });
});

describe("pushRecentSku (shared recents record logic)", () => {
  it("caps at RECENTS_CAP, most-recent first", () => {
    let recents: string[] = [];
    for (let i = 0; i < 60; i++) recents = pushRecentSku(recents, `S-${i}`);
    expect(recents).toHaveLength(RECENTS_CAP);
    expect(recents[0]).toBe("S-59");
    expect(recents[RECENTS_CAP - 1]).toBe("S-10");
  });

  it("dedupes by normalised SKU and moves to the front", () => {
    let recents = pushRecentSku(pushRecentSku([], "A"), "B");
    recents = pushRecentSku(recents, "a");
    expect(recents).toEqual(["a", "B"]);
  });
});

describe("productKey", () => {
  it("trims and lowercases for case-insensitive storage keys", () => {
    expect(productKey("  BRK-100 ")).toBe("brk-100");
  });
});
