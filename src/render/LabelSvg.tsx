"use client";

import {
  evaluateVisibility,
  layoutText,
  measureTextCanvas,
  resolveText,
} from "@/engine";
import type { BindingContext, TextMeasurer } from "@/domain/binding";
import type {
  BarcodeElement,
  ImageElement,
  LabelElement,
  LabelTemplate,
  LineElement,
  QrCodeElement,
  RectangleElement,
  TextElement,
} from "@/domain/template";
import { ptToMm } from "@/domain/units";
import { encodeBarcode, encodeQr, type BarcodeModules } from "@/barcode";

export type LabelRenderMode = "print" | "editor";

export interface LabelSvgProps {
  template: LabelTemplate;
  context: BindingContext;
  /**
   * `print` renders exactly what comes out of the printer (hidden elements
   * stay invisible). `editor` ghosts hidden/conditionally-invisible elements
   * so they remain selectable, and marks overflowing text.
   */
  mode?: LabelRenderMode;
  measure?: TextMeasurer;
  /** Extra attributes for the root svg (e.g. style for on-screen sizing). */
  svgProps?: React.SVGProps<SVGSVGElement>;
}

let sharedMeasurer: TextMeasurer | null = null;

const measurerOrDefault = (measure?: TextMeasurer): TextMeasurer => {
  if (measure) return measure;
  sharedMeasurer ??= measureTextCanvas();
  return sharedMeasurer;
};

/**
 * One label rendered as SVG in millimetre user units
 * (`viewBox="0 0 widthMm heightMm"`). This is the single render path used by
 * the design canvas, previews, browser printing and PDF export — what you see
 * is what prints.
 */
export function LabelSvg({
  template,
  context,
  mode = "print",
  measure,
  svgProps,
}: LabelSvgProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${template.widthMm} ${template.heightMm}`}
      width={`${template.widthMm}mm`}
      height={`${template.heightMm}mm`}
      shapeRendering="geometricPrecision"
      {...svgProps}
    >
      <LabelBody template={template} context={context} mode={mode} measure={measure} />
    </svg>
  );
}

/**
 * Label contents without the svg root — used by the design canvas, which adds
 * interaction overlays inside its own svg.
 */
export function LabelBody({
  template,
  context,
  mode = "print",
  measure,
}: Omit<LabelSvgProps, "svgProps">) {
  const measureFn = measurerOrDefault(measure);
  const { widthMm, heightMm } = template;
  return (
    <>
      {template.background ? (
        <rect x={0} y={0} width={widthMm} height={heightMm} fill={template.background} />
      ) : (
        <rect x={0} y={0} width={widthMm} height={heightMm} fill="#ffffff" />
      )}
      {template.elements.map((element) => {
        const isVisible = evaluateVisibility(element.visibility, context);
        const suppressed = !isVisible || element.hidden;
        if (suppressed && mode === "print") return null;
        return (
          <ElementView
            key={element.id}
            element={element}
            context={context}
            suppressed={suppressed}
            measure={measureFn}
          />
        );
      })}
    </>
  );
}

function ElementView({
  element,
  context,
  suppressed,
  measure,
}: {
  element: LabelElement;
  context: BindingContext;
  suppressed: boolean;
  measure: TextMeasurer;
}) {
  const opacity = suppressed ? 0.22 : element.opacity;
  const content = (() => {
    switch (element.type) {
      case "text":
        return <TextView element={element} context={context} measure={measure} suppressed={suppressed} />;
      case "rectangle":
        return <RectangleView element={element} />;
      case "line":
        return <LineView element={element} />;
      case "image":
        return <ImageView element={element} />;
      case "barcode":
        return <BarcodeView element={element} context={context} />;
      case "qrcode":
        return <QrView element={element} context={context} />;
    }
  })();
  return (
    <g
      opacity={opacity}
      transform={
        element.rotationDeg
          ? `rotate(${element.rotationDeg} ${element.xMm + element.widthMm / 2} ${element.yMm + element.heightMm / 2})`
          : undefined
      }
    >
      {content}
    </g>
  );
}

function TextView({
  element,
  context,
  measure,
  suppressed,
}: {
  element: TextElement;
  context: BindingContext;
  measure: TextMeasurer;
  suppressed: boolean;
}) {
  const text = resolveText(element.content, context);
  const { style } = element;
  const layout = layoutText(
    {
      text,
      boxWidthMm: element.widthMm,
      boxHeightMm: element.heightMm,
      fontFamily: style.fontFamily,
      fontSizePt: style.fontSizePt,
      fontWeight: style.fontWeight,
      italic: style.italic,
      letterSpacingPt: style.letterSpacingPt,
      lineHeight: style.lineHeight,
      overflow: style.overflow,
      minFontSizePt: style.minFontSizePt,
      paddingMm: style.paddingMm,
    },
    measure,
  );
  if (layout.lines.length === 0) return null;

  const fontSizeMm = ptToMm(layout.fontSizePt);
  const letterSpacingMm = ptToMm(style.letterSpacingPt);
  const blockHeight = layout.lines.length * layout.lineHeightMm;
  const usableTop = element.yMm + style.paddingMm;
  const usableHeight = element.heightMm - style.paddingMm * 2;
  const blockTop =
    style.verticalAlign === "middle"
      ? usableTop + (usableHeight - blockHeight) / 2
      : style.verticalAlign === "bottom"
        ? usableTop + usableHeight - blockHeight
        : usableTop;
  const anchorX =
    style.textAlign === "center"
      ? element.xMm + element.widthMm / 2
      : style.textAlign === "right"
        ? element.xMm + element.widthMm - style.paddingMm
        : element.xMm + style.paddingMm;
  const textAnchor =
    style.textAlign === "center" ? "middle" : style.textAlign === "right" ? "end" : "start";
  const fontWeight = style.fontWeight >= 600 ? 700 : style.fontWeight >= 500 ? 600 : 400;

  return (
    <g>
      {style.background ? (
        <rect
          x={element.xMm}
          y={element.yMm}
          width={element.widthMm}
          height={element.heightMm}
          fill={style.background}
        />
      ) : null}
      {layout.lines.map((line, index) => {
        const baseline = blockTop + fontSizeMm * 0.82 + index * layout.lineHeightMm;
        return (
          <text
            key={index}
            x={anchorX}
            y={baseline}
            fill={style.color}
            fontFamily={style.fontFamily}
            fontSize={fontSizeMm}
            fontWeight={fontWeight}
            fontStyle={style.italic ? "italic" : undefined}
            letterSpacing={letterSpacingMm || undefined}
            textAnchor={textAnchor}
            xmlSpace="preserve"
          >
            {line}
          </text>
        );
      })}
      {style.underline
        ? layout.lines.map((line, index) => {
            const width = measure(
              line,
              style.fontFamily,
              layout.fontSizePt,
              style.letterSpacingPt,
              fontWeight >= 600,
              style.italic,
            );
            const baseline = blockTop + fontSizeMm * 0.82 + index * layout.lineHeightMm;
            const x1 =
              style.textAlign === "center"
                ? anchorX - width / 2
                : style.textAlign === "right"
                  ? anchorX - width
                  : anchorX;
            return (
              <line
                key={`u${index}`}
                x1={x1}
                x2={x1 + width}
                y1={baseline + fontSizeMm * 0.14}
                y2={baseline + fontSizeMm * 0.14}
                stroke={style.color}
                strokeWidth={fontSizeMm * 0.06}
              />
            );
          })
        : null}
      {layout.overflowed && !suppressed ? (
        <rect
          x={element.xMm}
          y={element.yMm}
          width={element.widthMm}
          height={element.heightMm}
          fill="none"
          stroke="#ef4444"
          strokeWidth={0.3}
          strokeDasharray="1 0.6"
          opacity={0.85}
        />
      ) : null}
    </g>
  );
}

function RectangleView({ element }: { element: RectangleElement }) {
  return (
    <rect
      x={element.xMm + element.strokeWidthMm / 2}
      y={element.yMm + element.strokeWidthMm / 2}
      width={Math.max(0, element.widthMm - element.strokeWidthMm)}
      height={Math.max(0, element.heightMm - element.strokeWidthMm)}
      rx={element.cornerRadiusMm}
      ry={element.cornerRadiusMm}
      fill={element.fill ?? "none"}
      stroke={element.stroke ?? "none"}
      strokeWidth={element.strokeWidthMm}
    />
  );
}

function LineView({ element }: { element: LineElement }) {
  const cy = element.yMm + element.heightMm / 2;
  return (
    <line
      x1={element.xMm}
      x2={element.xMm + element.widthMm}
      y1={cy}
      y2={cy}
      stroke={element.stroke}
      strokeWidth={element.strokeWidthMm}
      strokeDasharray={element.dashed ? `${element.strokeWidthMm * 2} ${element.strokeWidthMm * 2}` : undefined}
    />
  );
}

function ImageView({ element }: { element: ImageElement }) {
  if (!element.src) return null;
  const preserveAspectRatio =
    element.fit === "stretch"
      ? "none"
      : element.fit === "cover"
        ? "xMidYMid slice"
        : "xMidYMid meet";
  return (
    <image
      href={element.src}
      x={element.xMm}
      y={element.yMm}
      width={element.widthMm}
      height={element.heightMm}
      preserveAspectRatio={preserveAspectRatio}
    />
  );
}

/** Shared module-grid → millimetre rects mapper for barcode + QR. */
function modulesToRects(
  modules: BarcodeModules,
  box: { xMm: number; yMm: number; widthMm: number; heightMm: number },
  color: string,
) {
  const scale = box.widthMm / modules.widthModules;
  const scaleY = box.heightMm / modules.heightModules;
  return modules.rects.map((rect, index) => (
    <rect
      key={index}
      x={box.xMm + rect.x * scale}
      y={box.yMm + rect.y * scaleY}
      width={rect.w * scale}
      height={rect.h * scaleY}
      fill={color}
    />
  ));
}

function BarcodeView({
  element,
  context,
}: {
  element: BarcodeElement;
  context: BindingContext;
}) {
  const value = resolveText(element.content, context);

  if (value.trim() === "") {
    return (
      <g>
        <BarcodePlaceholder element={element} tone="empty" message="Barcode · no data yet" />
      </g>
    );
  }

  let modules: BarcodeModules;
  try {
    modules = encodeBarcode(element.symbology, value.trim(), element.quietZoneModules);
  } catch (err) {
    return (
      <BarcodePlaceholder
        element={element}
        message={err instanceof Error ? err.message : "Invalid barcode"}
      />
    );
  }

  // Symbologies with a reserved text band (EAN-13) draw their human-readable
  // digits inside it; others draw digits below the bars.
  const band = modules.textBand;
  const textHeightMm = element.showText && !band ? ptToMm(element.fontSizePt) * 1.35 : 0;
  const barHeightMm = Math.max(1, element.heightMm - textHeightMm);
  const bandCenterMm = band
    ? element.yMm + ((band.yStart + band.yEnd) / 2 / modules.heightModules) * barHeightMm
    : 0;

  return (
    <g>
      {modulesToRects(modules, {
        xMm: element.xMm,
        yMm: element.yMm,
        widthMm: element.widthMm,
        heightMm: barHeightMm,
      }, "#000000")}
      {element.showText ? (
        <text
          x={element.xMm + element.widthMm / 2}
          y={
            band
              ? bandCenterMm + ptToMm(element.fontSizePt) * 0.35
              : element.yMm + barHeightMm + ptToMm(element.fontSizePt) * 1.05
          }
          fill="#000000"
          fontFamily="Arial"
          fontSize={ptToMm(element.fontSizePt)}
          fontWeight={400}
          textAnchor="middle"
          xmlSpace="preserve"
        >
          {value.trim()}
        </text>
      ) : null}
    </g>
  );
}

function QrView({ element, context }: { element: QrCodeElement; context: BindingContext }) {
  const value = resolveText(element.content, context);
  if (value.trim() === "") {
    return <BarcodePlaceholder element={element} tone="empty" message="QR code · no data yet" />;
  }
  let modules: BarcodeModules;
  try {
    modules = encodeQr(value.trim(), element.ecc, element.quietModules);
  } catch (err) {
    return (
      <BarcodePlaceholder
        element={element}
        message={err instanceof Error ? err.message : "Invalid QR code"}
      />
    );
  }
  const sideMm = Math.min(element.widthMm, element.heightMm);
  const offsetX = element.xMm + (element.widthMm - sideMm) / 2;
  const offsetY = element.yMm + (element.heightMm - sideMm) / 2;
  return (
    <g>
      {modulesToRects(
        modules,
        { xMm: offsetX, yMm: offsetY, widthMm: sideMm, heightMm: sideMm },
        "#000000",
      )}
    </g>
  );
}

/**
 * Stand-in for a barcode/QR that cannot be drawn. "empty" is the normal state
 * before a product is loaded, so it stays neutral; "error" means the value is
 * invalid for the symbology and is shown in red.
 */
function BarcodePlaceholder({
  element,
  message,
  tone = "error",
}: {
  element: LabelElement;
  message: string;
  tone?: "empty" | "error";
}) {
  const empty = tone === "empty";
  const fontSizeMm = Math.min(1.8, Math.max(1, element.heightMm * 0.22));
  return (
    <g>
      <rect
        x={element.xMm}
        y={element.yMm}
        width={element.widthMm}
        height={element.heightMm}
        fill={empty ? "#f3f6f5" : "#fef2f2"}
        stroke={empty ? "#b4c4bf" : "#ef4444"}
        strokeWidth={empty ? 0.2 : 0.3}
        strokeDasharray="1 0.6"
      />
      <text
        x={element.xMm + element.widthMm / 2}
        y={element.yMm + element.heightMm / 2 + fontSizeMm * 0.35}
        fill={empty ? "#6b807b" : "#b91c1c"}
        fontFamily="Arial"
        fontSize={fontSizeMm}
        textAnchor="middle"
      >
        {message}
      </text>
    </g>
  );
}
