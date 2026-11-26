import type { TextMeasurer } from "@/domain/binding";
import { ptToMm, pxToMm } from "@/domain/units";

/**
 * Browser text measurement via a cached offscreen canvas.
 *
 * Created lazily (no canvas at module import time — tests run in jsdom).
 * Canvas `measureText` ignores letter spacing, so it is added per character,
 * matching the trailing-spacing behaviour of CSS/SVG letter-spacing.
 *
 * When 2D canvas is unavailable (jsdom, workers without OffscreenCanvas) the
 * measurer degrades to a deterministic per-character estimate so layout still
 * works; real browsers always use the canvas path.
 */
export function measureTextCanvas(): TextMeasurer {
  let ctx: CanvasRenderingContext2D | null | undefined;
  return (text, fontFamily, fontSizePt, letterSpacingPt, bold, italic) => {
    ctx ??= createMeasureContext();
    const spacing = text.length * ptToMm(letterSpacingPt);
    if (!ctx) {
      // ~0.52 em average glyph advance for proportional sans fonts.
      return text.length * ptToMm(fontSizePt) * 0.52 * (bold ? 1.05 : 1) + spacing;
    }
    const quoted = /[\s,]/.test(fontFamily) ? `"${fontFamily}"` : fontFamily;
    ctx.font = `${italic ? "italic " : ""}${bold ? "bold " : ""}${fontSizePt}pt ${quoted}`;
    return pxToMm(ctx.measureText(text).width) + spacing;
  };
}

function createMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  return document.createElement("canvas").getContext("2d") ?? null;
}
