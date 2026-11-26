import {
  productField,
  type LabelRuntimeData,
  type Product,
} from "./product";

/**
 * Everything a template can bind against at render time.
 *
 * Field lookup precedence for product fields:
 *   1. runtime overrides (label-only, temporary)
 *   2. product master data
 * `quantity` is only ever read from runtime data — a product can't define it
 * and an override can't smuggle it in.
 */
export interface BindingContext {
  product: Product;
  runtime: LabelRuntimeData;
  /** System fields, pre-formatted strings computed at render time. */
  system: {
    date: string; // YYYY-MM-DD
    time: string; // HH:mm
    datetime: string; // YYYY-MM-DD HH:mm
    dateIso: string;
  };
}

export function createBindingContext(
  product: Product,
  runtime: LabelRuntimeData,
  now: Date = new Date(),
): BindingContext {
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return {
    product,
    runtime,
    system: {
      date,
      time,
      datetime: `${date} ${time}`,
      dateIso: now.toISOString(),
    },
  };
}

/**
 * Resolves a single field name against the binding context.
 * Returns undefined when the field has no value (empty strings count as
 * missing — labels must never render blank noise).
 */
export function contextField(
  ctx: BindingContext,
  name: string,
): string | number | undefined {
  if (name === "quantity") {
    return ctx.runtime.quantity;
  }
  if (name === "date") return ctx.system.date;
  if (name === "time") return ctx.system.time;
  if (name === "datetime") return ctx.system.datetime;

  const override = ctx.runtime.overrides?.[name];
  if (override !== undefined) {
    const trimmed = override.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  return productField(ctx.product, name);
}

/** All field names a context can resolve (product + runtime + system). */
export function contextFieldNames(ctx: BindingContext): string[] {
  const names = new Set<string>(["quantity", "date", "time", "datetime"]);
  for (const key of Object.keys(ctx.product)) names.add(key);
  for (const key of Object.keys(ctx.runtime.overrides ?? {})) names.add(key);
  return [...names];
}

/**
 * Shared render contracts between the engine and the SVG renderer.
 * `TextMeasurer` returns text width in millimetres for a given font setup;
 * injectable so layout logic is testable without a DOM.
 */
export type TextMeasurer = (
  text: string,
  fontFamily: string,
  fontSizePt: number,
  letterSpacingPt: number,
  bold: boolean,
  italic: boolean,
) => number;

export interface TextLayoutRequest {
  text: string;
  boxWidthMm: number;
  boxHeightMm: number;
  fontFamily: string;
  fontSizePt: number;
  fontWeight: number;
  italic: boolean;
  letterSpacingPt: number;
  lineHeight: number;
  overflow: "wrap-shrink" | "wrap" | "clip" | "ellipsis" | "fixed";
  minFontSizePt: number;
  paddingMm: number;
}

export interface TextLayout {
  /** Final lines of text to draw (may be clipped/ellipsised). */
  lines: string[];
  /** The effective font size after any shrink-to-fit. */
  fontSizePt: number;
  lineHeightMm: number;
  /** True when content did not fit and was clipped/ellipsised/shrunk to min. */
  overflowed: boolean;
}
