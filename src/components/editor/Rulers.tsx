"use client";

import { SCREEN_PX_PER_MM } from "@/domain/units";

const RULER_PX = 18;

/**
 * Millimetre rulers flanking the label. Click adds a draggable guide; drag a
 * guide back onto the ruler to remove it. Tick density adapts to zoom so the
 * ruler never turns into noise.
 */
export function Rulers({
  widthMm,
  heightMm,
  zoom,
  onAddGuide,
}: {
  widthMm: number;
  heightMm: number;
  zoom: number;
  onAddGuide(orientation: "vertical" | "horizontal", positionMm: number): void;
}) {
  const pxPerMm = SCREEN_PX_PER_MM * zoom;
  const stepMm = pxPerMm < 3 ? 10 : pxPerMm < 7 ? 5 : 1;
  const ticks: { mm: number; major: boolean }[] = [];
  for (let mm = 0; mm <= Math.max(widthMm, heightMm); mm += stepMm) {
    ticks.push({ mm, major: mm % (stepMm * 5) === 0 });
  }
  return (
    <>
      <svg
        width={widthMm * pxPerMm}
        height={RULER_PX}
        className="absolute left-0 top-0 cursor-pointer"
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          onAddGuide("vertical", (e.clientX - rect.left) / pxPerMm);
        }}
      >
        <rect width="100%" height="100%" fill="var(--color-panel-2)" />
        {ticks
          .filter((t) => t.mm <= widthMm)
          .map((t) => (
            <g key={t.mm}>
              <line
                x1={t.mm * pxPerMm}
                x2={t.mm * pxPerMm}
                y1={t.major ? 4 : 11}
                y2={RULER_PX}
                stroke="var(--color-ink-faint)"
                strokeWidth={1}
              />
              {t.major && t.mm > 0 ? (
                <text
                  x={t.mm * pxPerMm + 2}
                  y={8}
                  fontSize={8}
                  fill="var(--color-ink-faint)"
                >
                  {t.mm}
                </text>
              ) : null}
            </g>
          ))}
      </svg>
      <svg
        width={RULER_PX}
        height={heightMm * pxPerMm}
        className="absolute left-0 top-0 cursor-pointer"
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          onAddGuide("horizontal", (e.clientY - rect.top) / pxPerMm);
        }}
      >
        <rect width="100%" height="100%" fill="var(--color-panel-2)" />
        {ticks
          .filter((t) => t.mm <= heightMm)
          .map((t) => (
            <g key={t.mm}>
              <line
                x1={t.major ? 4 : 11}
                x2={RULER_PX}
                y1={t.mm * pxPerMm}
                y2={t.mm * pxPerMm}
                stroke="var(--color-ink-faint)"
                strokeWidth={1}
              />
              {t.major && t.mm > 0 ? (
                <text
                  x={2}
                  y={t.mm * pxPerMm + 8}
                  fontSize={8}
                  fill="var(--color-ink-faint)"
                >
                  {t.mm}
                </text>
              ) : null}
            </g>
          ))}
      </svg>
    </>
  );
}

export const RULER_OFFSET_PX = RULER_PX;
