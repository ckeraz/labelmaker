import { z } from "zod";

/**
 * Application preferences and print settings — persisted locally, never
 * mixed into catalogue or template data.
 */
export type AfterPrintBehaviour =
  | "clear-and-focus-sku" // default: ready for the next scan
  | "keep-product"
  | "keep-product-and-quantity";

export interface AppSettings {
  /** Keep packed quantity when a new SKU loads (default: false). */
  rememberQuantity: boolean;
  afterPrint: AfterPrintBehaviour;
  /** Focus the quantity input after a product loads (default: true). */
  focusQuantityAfterLoad: boolean;
  /** Open the preview dialog instead of printing straight away. */
  showPrintPreviewBeforePrint: boolean;
  defaultTemplateId: string | null;
  /**
   * Non-printable edge of the printer, shown as a guide on the canvas so
   * designs keep clear of it. Does not change the printed page size.
   */
  printerMarginMm: { top: number; right: number; bottom: number; left: number };
  /**
   * Keyboard-wedge scanners usually finish a scan with Enter, but some send
   * Tab. When on, Tab in a non-empty SKU field loads the product instead of
   * moving focus.
   */
  scannerTabSubmits: boolean;
  /** Characters stripped from the start of a scan if present (e.g. "*" or "]C1"). */
  scannerPrefix: string;
  /** Characters stripped from the end of a scan if present (e.g. "*"). */
  scannerSuffix: string;
  /** Pack: scan/quantity/print only. Design: canvas and inspector. */
  workspaceMode: WorkspaceMode;
  /** Short sounds for scans and prints, for when nobody is looking at the screen. */
  sounds: boolean;
}

export type WorkspaceMode = "pack" | "design";

export const defaultSettings = (): AppSettings => ({
  rememberQuantity: false,
  afterPrint: "clear-and-focus-sku",
  focusQuantityAfterLoad: true,
  showPrintPreviewBeforePrint: true,
  defaultTemplateId: null,
  printerMarginMm: { top: 0, right: 0, bottom: 0, left: 0 },
  scannerTabSubmits: true,
  scannerPrefix: "",
  scannerSuffix: "",
  workspaceMode: "pack",
  sounds: false,
});

// Fields added after the first release carry defaults so settings saved by an
// older version still parse instead of silently resetting everything.
export const appSettingsSchema = z.object({
  rememberQuantity: z.boolean(),
  afterPrint: z.enum([
    "clear-and-focus-sku",
    "keep-product",
    "keep-product-and-quantity",
  ]),
  focusQuantityAfterLoad: z.boolean(),
  showPrintPreviewBeforePrint: z.boolean(),
  defaultTemplateId: z.string().nullable(),
  printerMarginMm: z.object({
    top: z.number().nonnegative(),
    right: z.number().nonnegative(),
    bottom: z.number().nonnegative(),
    left: z.number().nonnegative(),
  }),
  scannerTabSubmits: z.boolean().default(true),
  scannerPrefix: z.string().max(16).default(""),
  scannerSuffix: z.string().max(16).default(""),
  workspaceMode: z.enum(["pack", "design"]).default("pack"),
  sounds: z.boolean().default(false),
});

/**
 * Clean a raw scanner/keyboard entry before SKU lookup: trims whitespace and
 * removes the configured prefix/suffix once each, if present. Typed entries
 * without them pass through unchanged.
 */
export function normaliseScan(
  raw: string,
  scanner: Pick<AppSettings, "scannerPrefix" | "scannerSuffix">,
): string {
  let value = raw.trim();
  const { scannerPrefix: prefix, scannerSuffix: suffix } = scanner;
  if (prefix && value.startsWith(prefix)) value = value.slice(prefix.length);
  if (suffix && value.endsWith(suffix)) value = value.slice(0, value.length - suffix.length);
  return value.trim();
}
