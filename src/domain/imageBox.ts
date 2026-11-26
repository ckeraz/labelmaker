import type { LabelTemplate } from "./template";

export interface ImageBox {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

const round = (mm: number) => Math.round(mm * 10) / 10;

/**
 * Where a newly uploaded image goes: the image's aspect ratio, as large as
 * fits in half the template's safe area (so it never covers the whole label),
 * centred in the safe area.
 */
export function imageBoxForTemplate(
  widthPx: number,
  heightPx: number,
  template: Pick<LabelTemplate, "widthMm" | "heightMm" | "marginMm">,
): ImageBox {
  const m = template.marginMm;
  const safeW = Math.max(1, template.widthMm - m.left - m.right);
  const safeH = Math.max(1, template.heightMm - m.top - m.bottom);
  const aspect = widthPx > 0 && heightPx > 0 ? widthPx / heightPx : 1;
  const maxW = safeW / 2;
  const maxH = safeH / 2;
  let widthMm = maxW;
  let heightMm = widthMm / aspect;
  if (heightMm > maxH) {
    heightMm = maxH;
    widthMm = heightMm * aspect;
  }
  return {
    xMm: round(m.left + (safeW - widthMm) / 2),
    yMm: round(m.top + (safeH - heightMm) / 2),
    widthMm: round(widthMm),
    heightMm: round(heightMm),
  };
}
