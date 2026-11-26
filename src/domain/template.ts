import { z } from "zod";

/**
 * Label template schema (version 2).
 *
 * Everything is serialisable JSON, every geometry value is millimetres.
 * Array order of `elements` is stacking order (index 0 = bottom).
 */

export const TEMPLATE_SCHEMA_VERSION = 2;

/* ------------------------------------------------------------------ */
/* Conditional visibility                                             */
/* ------------------------------------------------------------------ */

/**
 * Structured, constrained visibility rules — deliberately NOT JavaScript.
 * Covers "visible when quantity exists", "option1 exists",
 * "category equals Hardware", numeric comparisons, etc.
 */
export type VisibilityRule =
  | { kind: "always" }
  | { kind: "fieldExists"; field: string }
  | { kind: "fieldMissing"; field: string }
  | {
      kind: "fieldEquals";
      field: string;
      value: string;
      caseInsensitive?: boolean;
    }
  | {
      kind: "fieldNotEquals";
      field: string;
      value: string;
      caseInsensitive?: boolean;
    }
  | {
      kind: "fieldContains";
      field: string;
      value: string;
      caseInsensitive?: boolean;
    }
  | { kind: "fieldGreaterThan"; field: string; value: number }
  | { kind: "fieldLessThan"; field: string; value: number };

export const alwaysVisible: VisibilityRule = { kind: "always" };

/** Default rule for the packed-quantity element: show only when present. */
export const quantityVisibility: VisibilityRule = {
  kind: "fieldExists",
  field: "quantity",
};

export const visibilityRuleSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("always") }),
  z.object({ kind: z.literal("fieldExists"), field: z.string().min(1) }),
  z.object({ kind: z.literal("fieldMissing"), field: z.string().min(1) }),
  z.object({
    kind: z.literal("fieldEquals"),
    field: z.string().min(1),
    value: z.string(),
    caseInsensitive: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("fieldNotEquals"),
    field: z.string().min(1),
    value: z.string(),
    caseInsensitive: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("fieldContains"),
    field: z.string().min(1),
    value: z.string(),
    caseInsensitive: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("fieldGreaterThan"),
    field: z.string().min(1),
    value: z.number(),
  }),
  z.object({
    kind: z.literal("fieldLessThan"),
    field: z.string().min(1),
    value: z.number(),
  }),
]);

/* ------------------------------------------------------------------ */
/* Elements                                                           */
/* ------------------------------------------------------------------ */

export type ElementType =
  | "text"
  | "rectangle"
  | "line"
  | "image"
  | "barcode"
  | "qrcode";

export const elementTypes: readonly ElementType[] = [
  "text",
  "rectangle",
  "line",
  "image",
  "barcode",
  "qrcode",
];

export interface ElementBase {
  id: string;
  type: ElementType;
  name: string;
  /** Position and size, canonical millimetres, relative to the label. */
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotationDeg: number;
  locked: boolean;
  hidden: boolean;
  opacity: number;
  visibility: VisibilityRule;
}

export type TextAlign = "left" | "center" | "right";
export type VerticalAlign = "top" | "middle" | "bottom";
export type TextOverflowMode =
  | "wrap-shrink"
  | "wrap"
  | "clip"
  | "ellipsis"
  | "fixed";

export interface TextStyle {
  fontFamily: string;
  /** Typography is expressed in points (1 pt = 1/72 in); geometry in mm. */
  fontSizePt: number;
  fontWeight: number;
  italic: boolean;
  underline: boolean;
  textAlign: TextAlign;
  verticalAlign: VerticalAlign;
  lineHeight: number;
  letterSpacingPt: number;
  color: string;
  /** How content overflows its box: wrap/shrink, wrap, clip, ellipsis, fixed. */
  overflow: TextOverflowMode;
  /** Lower bound for shrink-to-fit in `wrap-shrink` mode. */
  minFontSizePt: number;
  paddingMm: number;
  background: string | null;
}

export interface TextElement extends ElementBase {
  type: "text";
  /** Static text and/or `{{binding}}` expressions. */
  content: string;
  style: TextStyle;
}

export interface RectangleElement extends ElementBase {
  type: "rectangle";
  fill: string | null;
  stroke: string | null;
  strokeWidthMm: number;
  cornerRadiusMm: number;
}

export interface LineElement extends ElementBase {
  type: "line";
  stroke: string;
  strokeWidthMm: number;
  dashed: boolean;
}

export interface ImageElement extends ElementBase {
  type: "image";
  /** Asset id (persistent) and/or direct data URL. */
  assetId: string | null;
  src: string;
  fit: "contain" | "cover" | "stretch";
}

export type BarcodeSymbology = "code128" | "code39" | "ean13";

export interface BarcodeElement extends ElementBase {
  type: "barcode";
  symbology: BarcodeSymbology;
  /** Binding expression, e.g. `{{sku}}` or any catalogue field. */
  content: string;
  showText: boolean;
  fontSizePt: number;
  quietZoneModules: number;
}

export interface QrCodeElement extends ElementBase {
  type: "qrcode";
  content: string;
  ecc: "L" | "M" | "Q" | "H";
  quietModules: number;
}

export type LabelElement =
  | TextElement
  | RectangleElement
  | LineElement
  | ImageElement
  | BarcodeElement
  | QrCodeElement;

/* ------------------------------------------------------------------ */
/* Template                                                           */
/* ------------------------------------------------------------------ */

export interface TemplateAssociations {
  skus: string[];
  categories: string[];
  families: string[];
}

export interface LabelTemplate {
  id: string;
  schemaVersion: number;
  name: string;
  description: string;
  widthMm: number;
  heightMm: number;
  /** Safe-area inset from each label edge (mm). */
  marginMm: { top: number; right: number; bottom: number; left: number };
  background: string | null;
  gridSizeMm: number;
  snapToGrid: boolean;
  snapToElements: boolean;
  /** Bottom-to-top stacking order. */
  elements: LabelElement[];
  favorite: boolean;
  associations: TemplateAssociations;
  createdAt: number;
  updatedAt: number;
}

export const FONT_FAMILIES: readonly string[] = [
  "Arial",
  "Helvetica",
  "Times New Roman",
  "Courier New",
  "Verdana",
  "Tahoma",
  "Trebuchet MS",
  "Georgia",
];

export const DEFAULT_FONT_FAMILY = "Arial";

export const defaultTextStyle = (): TextStyle => ({
  fontFamily: DEFAULT_FONT_FAMILY,
  fontSizePt: 9,
  fontWeight: 700,
  italic: false,
  underline: false,
  textAlign: "left",
  verticalAlign: "top",
  lineHeight: 1.2,
  letterSpacingPt: 0,
  color: "#000000",
  overflow: "wrap-shrink",
  minFontSizePt: 5,
  paddingMm: 0,
  background: null,
});

/* ------------------------------------------------------------------ */
/* Element factories                                                  */
/* ------------------------------------------------------------------ */

const baseDefaults = () => ({
  xMm: 3,
  yMm: 3,
  widthMm: 30,
  heightMm: 8,
  rotationDeg: 0,
  locked: false,
  hidden: false,
  opacity: 1,
  visibility: alwaysVisible,
});

export function createTextElement(
  init: Partial<TextElement> & { content: string },
): TextElement {
  return {
    ...baseDefaults(),
    ...init,
    id: init.id ?? newElementId("text"),
    type: "text",
    name: init.name ?? "Text",
    style: { ...defaultTextStyle(), ...(init.style ?? {}) },
    visibility: init.visibility ?? alwaysVisible,
  };
}

export function createRectangleElement(
  init: Partial<RectangleElement> = {},
): RectangleElement {
  return {
    ...baseDefaults(),
    ...init,
    id: init.id ?? newElementId("rect"),
    type: "rectangle",
    name: init.name ?? "Rectangle",
    widthMm: init.widthMm ?? 40,
    heightMm: init.heightMm ?? 20,
    fill: init.fill === undefined ? null : init.fill,
    stroke: init.stroke === undefined ? "#000000" : init.stroke,
    strokeWidthMm: init.strokeWidthMm ?? 0.5,
    cornerRadiusMm: init.cornerRadiusMm ?? 0,
    visibility: init.visibility ?? alwaysVisible,
  };
}

export function createLineElement(init: Partial<LineElement> = {}): LineElement {
  return {
    ...baseDefaults(),
    ...init,
    id: init.id ?? newElementId("line"),
    type: "line",
    name: init.name ?? "Line",
    widthMm: init.widthMm ?? 40,
    heightMm: init.heightMm ?? 0.5,
    stroke: init.stroke ?? "#000000",
    strokeWidthMm: init.strokeWidthMm ?? 0.5,
    dashed: init.dashed ?? false,
    visibility: init.visibility ?? alwaysVisible,
  };
}

export function createImageElement(
  init: Partial<ImageElement> & { src: string },
): ImageElement {
  return {
    ...baseDefaults(),
    ...init,
    id: init.id ?? newElementId("image"),
    type: "image",
    name: init.name ?? "Image",
    widthMm: init.widthMm ?? 30,
    heightMm: init.heightMm ?? 20,
    assetId: init.assetId ?? null,
    fit: init.fit ?? "contain",
    visibility: init.visibility ?? alwaysVisible,
  };
}

export function createBarcodeElement(
  init: Partial<BarcodeElement> & { content: string },
): BarcodeElement {
  return {
    ...baseDefaults(),
    ...init,
    id: init.id ?? newElementId("barcode"),
    type: "barcode",
    name: init.name ?? "Barcode",
    widthMm: init.widthMm ?? 45,
    heightMm: init.heightMm ?? 14,
    symbology: init.symbology ?? "code128",
    showText: init.showText ?? true,
    fontSizePt: init.fontSizePt ?? 8,
    quietZoneModules: init.quietZoneModules ?? 10,
    visibility: init.visibility ?? alwaysVisible,
  };
}

export function createQrCodeElement(
  init: Partial<QrCodeElement> & { content: string },
): QrCodeElement {
  return {
    ...baseDefaults(),
    ...init,
    id: init.id ?? newElementId("qr"),
    type: "qrcode",
    name: init.name ?? "QR Code",
    widthMm: init.widthMm ?? 20,
    heightMm: init.heightMm ?? 20,
    ecc: init.ecc ?? "M",
    quietModules: init.quietModules ?? 2,
    visibility: init.visibility ?? alwaysVisible,
  };
}

let elementCounter = 0;
export function newElementId(type: string): string {
  elementCounter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${type}_${Date.now().toString(36)}_${elementCounter}${rand}`;
}

export function createBlankTemplate(init: {
  name: string;
  widthMm: number;
  heightMm: number;
  id?: string;
  elements?: LabelElement[];
}): LabelTemplate {
  const now = Date.now();
  return {
    id: init.id ?? newElementId("tpl"),
    schemaVersion: TEMPLATE_SCHEMA_VERSION,
    name: init.name,
    description: "",
    widthMm: init.widthMm,
    heightMm: init.heightMm,
    marginMm: { top: 2, right: 2, bottom: 2, left: 2 },
    background: null,
    gridSizeMm: 1,
    snapToGrid: true,
    snapToElements: true,
    elements: init.elements ?? [],
    favorite: false,
    associations: { skus: [], categories: [], families: [] },
    createdAt: now,
    updatedAt: now,
  };
}

/* ------------------------------------------------------------------ */
/* Zod schema + (de)serialisation + migration                         */
/* ------------------------------------------------------------------ */

const elementBaseShape = {
  id: z.string().min(1),
  name: z.string(),
  xMm: z.number().finite(),
  yMm: z.number().finite(),
  widthMm: z.number().finite().nonnegative(),
  heightMm: z.number().finite().nonnegative(),
  rotationDeg: z.number().finite(),
  locked: z.boolean(),
  hidden: z.boolean(),
  opacity: z.number().min(0).max(1),
  visibility: visibilityRuleSchema,
};

export const textElementSchema = z.object({
  ...elementBaseShape,
  type: z.literal("text"),
  content: z.string(),
  style: z.object({
    fontFamily: z.string(),
    fontSizePt: z.number().positive(),
    fontWeight: z.number().min(100).max(900),
    italic: z.boolean(),
    underline: z.boolean(),
    textAlign: z.enum(["left", "center", "right"]),
    verticalAlign: z.enum(["top", "middle", "bottom"]),
    lineHeight: z.number().positive(),
    letterSpacingPt: z.number(),
    color: z.string(),
    overflow: z.enum(["wrap-shrink", "wrap", "clip", "ellipsis", "fixed"]),
    minFontSizePt: z.number().positive(),
    paddingMm: z.number().nonnegative(),
    background: z.string().nullable(),
  }),
});

export const rectangleElementSchema = z.object({
  ...elementBaseShape,
  type: z.literal("rectangle"),
  fill: z.string().nullable(),
  stroke: z.string().nullable(),
  strokeWidthMm: z.number().nonnegative(),
  cornerRadiusMm: z.number().nonnegative(),
});

export const lineElementSchema = z.object({
  ...elementBaseShape,
  type: z.literal("line"),
  stroke: z.string(),
  strokeWidthMm: z.number().nonnegative(),
  dashed: z.boolean(),
});

export const imageElementSchema = z.object({
  ...elementBaseShape,
  type: z.literal("image"),
  assetId: z.string().nullable(),
  src: z.string(),
  fit: z.enum(["contain", "cover", "stretch"]),
});

export const barcodeElementSchema = z.object({
  ...elementBaseShape,
  type: z.literal("barcode"),
  symbology: z.enum(["code128", "code39", "ean13"]),
  content: z.string(),
  showText: z.boolean(),
  fontSizePt: z.number().positive(),
  quietZoneModules: z.number().nonnegative(),
});

export const qrCodeElementSchema = z.object({
  ...elementBaseShape,
  type: z.literal("qrcode"),
  content: z.string(),
  ecc: z.enum(["L", "M", "Q", "H"]),
  quietModules: z.number().nonnegative(),
});

export const labelElementSchema = z.discriminatedUnion("type", [
  textElementSchema,
  rectangleElementSchema,
  lineElementSchema,
  imageElementSchema,
  barcodeElementSchema,
  qrCodeElementSchema,
]);

export const labelTemplateSchema = z.object({
  id: z.string().min(1),
  schemaVersion: z.number().int().positive(),
  name: z.string().min(1),
  description: z.string(),
  widthMm: z.number().positive(),
  heightMm: z.number().positive(),
  marginMm: z.object({
    top: z.number().nonnegative(),
    right: z.number().nonnegative(),
    bottom: z.number().nonnegative(),
    left: z.number().nonnegative(),
  }),
  background: z.string().nullable(),
  gridSizeMm: z.number().positive(),
  snapToGrid: z.boolean(),
  snapToElements: z.boolean(),
  elements: z.array(labelElementSchema),
  favorite: z.boolean(),
  associations: z.object({
    skus: z.array(z.string()),
    categories: z.array(z.string()),
    families: z.array(z.string()),
  }),
  createdAt: z.number(),
  updatedAt: z.number(),
});

/**
 * Legacy v1 visibility shape: `{ field, condition: "exists" | "equals" | … }`.
 * Migrated to the structured v2 rule union.
 */
function migrateVisibilityV1(raw: unknown): VisibilityRule {
  if (!raw || typeof raw !== "object") return alwaysVisible;
  const r = raw as Record<string, unknown>;
  const field = typeof r.field === "string" ? r.field : "";
  if (!field) return alwaysVisible;
  switch (r.condition) {
    case "exists":
      return { kind: "fieldExists", field };
    case "missing":
      return { kind: "fieldMissing", field };
    case "equals":
      return { kind: "fieldEquals", field, value: String(r.value ?? "") };
    case "notEquals":
      return { kind: "fieldNotEquals", field, value: String(r.value ?? "") };
    case "contains":
      return { kind: "fieldContains", field, value: String(r.value ?? "") };
    case "gt":
      return { kind: "fieldGreaterThan", field, value: Number(r.value ?? 0) };
    case "lt":
      return { kind: "fieldLessThan", field, value: Number(r.value ?? 0) };
    default:
      return alwaysVisible;
  }
}

function migrateElementV1(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  const type = typeof raw.type === "string" ? raw.type : "text";
  out.type = type;
  out.name = typeof raw.name === "string" && raw.name ? raw.name : type;
  out.visibility = migrateVisibilityV1(raw.visibility);
  out.opacity = typeof raw.opacity === "number" ? raw.opacity : 1;
  out.rotationDeg =
    typeof raw.rotationDeg === "number" ? raw.rotationDeg : Number(raw.rotation ?? 0);
  out.locked = raw.locked === true;
  out.hidden = raw.hidden === true;
  if (type === "text") {
    const style = (raw.style ?? {}) as Record<string, unknown>;
    out.content = typeof raw.content === "string" ? raw.content : "";
    out.style = { ...defaultTextStyle(), ...style };
    if (typeof raw.fontSizePt === "number") out.style = { ...(out.style as object), fontSizePt: raw.fontSizePt };
    if (typeof raw.fontWeight === "number") out.style = { ...(out.style as object), fontWeight: raw.fontWeight };
  } else if (type === "barcode") {
    out.content = typeof raw.content === "string" ? raw.content : "{{sku}}";
    out.symbology = typeof raw.symbology === "string" ? raw.symbology : "code128";
    out.showText = raw.showText !== false;
    out.fontSizePt = typeof raw.fontSizePt === "number" ? raw.fontSizePt : 8;
    out.quietZoneModules = typeof raw.quietZoneModules === "number" ? raw.quietZoneModules : 10;
  } else if (type === "qrcode") {
    out.content = typeof raw.content === "string" ? raw.content : "{{sku}}";
    out.ecc = typeof raw.ecc === "string" ? raw.ecc : "M";
    out.quietModules = typeof raw.quietModules === "number" ? raw.quietModules : 2;
  } else if (type === "rectangle") {
    out.fill = raw.fill === undefined ? null : raw.fill;
    out.stroke = raw.stroke === undefined ? "#000000" : raw.stroke;
    out.strokeWidthMm = typeof raw.strokeWidthMm === "number" ? raw.strokeWidthMm : 0.5;
    out.cornerRadiusMm = typeof raw.cornerRadiusMm === "number" ? raw.cornerRadiusMm : 0;
  } else if (type === "line") {
    out.stroke = typeof raw.stroke === "string" ? raw.stroke : "#000000";
    out.strokeWidthMm = typeof raw.strokeWidthMm === "number" ? raw.strokeWidthMm : 0.5;
    out.dashed = raw.dashed === true;
  } else if (type === "image") {
    out.src = typeof raw.src === "string" ? raw.src : "";
    out.assetId = typeof raw.assetId === "string" ? raw.assetId : null;
    out.fit = typeof raw.fit === "string" ? raw.fit : "contain";
  }
  return out;
}

/**
 * Accepts any historical template JSON and upgrades it to the current
 * schema version. Throws with a readable message when data is unusable.
 */
export function migrateTemplate(raw: unknown): LabelTemplate {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Template must be a JSON object");
  }
  const t = raw as Record<string, unknown>;
  const version = typeof t.schemaVersion === "number" ? t.schemaVersion : 1;
  if (version > TEMPLATE_SCHEMA_VERSION) {
    throw new Error(
      `Template schema version ${version} is newer than supported version ${TEMPLATE_SCHEMA_VERSION}`,
    );
  }

  const rawElements = Array.isArray(t.elements) ? t.elements : [];
  const elements =
    version < 2
      ? rawElements.map((e) => migrateElementV1(e as Record<string, unknown>))
      : rawElements;

  const candidate: Record<string, unknown> = {
    id: typeof t.id === "string" && t.id ? t.id : newElementId("tpl"),
    schemaVersion: TEMPLATE_SCHEMA_VERSION,
    name: typeof t.name === "string" && t.name ? t.name : "Imported template",
    description: typeof t.description === "string" ? t.description : "",
    widthMm: typeof t.widthMm === "number" ? t.widthMm : 62,
    heightMm: typeof t.heightMm === "number" ? t.heightMm : 50,
    marginMm:
      t.marginMm && typeof t.marginMm === "object"
        ? t.marginMm
        : { top: 2, right: 2, bottom: 2, left: 2 },
    background: typeof t.background === "string" ? t.background : null,
    gridSizeMm: typeof t.gridSizeMm === "number" ? t.gridSizeMm : 1,
    snapToGrid: t.snapToGrid !== false,
    snapToElements: t.snapToElements !== false,
    elements,
    favorite: t.favorite === true,
    associations:
      t.associations && typeof t.associations === "object"
        ? t.associations
        : { skus: [], categories: [], families: [] },
    createdAt: typeof t.createdAt === "number" ? t.createdAt : Date.now(),
    updatedAt: typeof t.updatedAt === "number" ? t.updatedAt : Date.now(),
  };

  const parsed = labelTemplateSchema.safeParse(candidate);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid label template — ${issues}`);
  }
  return parsed.data;
}

export function serializeTemplate(template: LabelTemplate): string {
  return JSON.stringify(template, null, 2);
}

export function deserializeTemplate(json: string): LabelTemplate {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error("Template file is not valid JSON");
  }
  return migrateTemplate(raw);
}

/** Deep clone used by history snapshots and duplication. */
export function cloneTemplate(template: LabelTemplate): LabelTemplate {
  return structuredClone(template);
}
