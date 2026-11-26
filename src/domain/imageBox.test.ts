import { describe, expect, it } from "vitest";
import { imageBoxForTemplate } from "./imageBox";

const label = { widthMm: 62, heightMm: 50, marginMm: { top: 3, right: 3, bottom: 3, left: 3 } };

describe("imageBoxForTemplate", () => {
  it("keeps a wide image's aspect ratio within half the safe area, centred", () => {
    // safe area 56 × 44 → max 28 × 22; 2:1 image → 28 × 14
    expect(imageBoxForTemplate(400, 200, label)).toEqual({ xMm: 17, yMm: 18, widthMm: 28, heightMm: 14 });
  });

  it("limits a tall image by height", () => {
    // 1:2 image → height 22, width 11
    expect(imageBoxForTemplate(100, 200, label)).toEqual({ xMm: 25.5, yMm: 14, widthMm: 11, heightMm: 22 });
  });

  it("falls back to a square for unknown dimensions", () => {
    const box = imageBoxForTemplate(0, 0, label);
    expect(box.widthMm).toBe(box.heightMm);
  });
});
