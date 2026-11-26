import {
  createBarcodeElement,
  createLineElement,
  createQrCodeElement,
  createRectangleElement,
  createTextElement,
  quantityVisibility,
  type LabelElement,
} from "@/domain/template";

/** Drag payload type for elements dragged from the Elements panel onto the canvas. */
export const INSERT_MIME = "application/x-labelmaker-insert";

export type InsertPayload =
  | { kind: "text" | "rectangle" | "line" | "barcode" | "qr" }
  | { kind: "binding"; field: string; name: string };

/** A fresh element for a palette entry, at the factory's default position. */
export function createInsertable(payload: InsertPayload): LabelElement {
  switch (payload.kind) {
    case "text":
      return createTextElement({ content: "Text" });
    case "rectangle":
      return createRectangleElement();
    case "line":
      return createLineElement();
    case "barcode":
      return createBarcodeElement({ content: "{{sku}}" });
    case "qr":
      return createQrCodeElement({ content: "{{sku}}" });
    case "binding":
      return createTextElement({
        content: `{{${payload.field}}}`,
        name: payload.name,
        ...(payload.field === "quantity" ? { visibility: quantityVisibility } : {}),
      });
  }
}

export function parseInsertPayload(raw: string): InsertPayload | null {
  try {
    const value = JSON.parse(raw) as Partial<InsertPayload> & { field?: unknown; name?: unknown };
    if (value.kind === "binding") {
      return typeof value.field === "string" && typeof value.name === "string"
        ? { kind: "binding", field: value.field, name: value.name }
        : null;
    }
    return value.kind && ["text", "rectangle", "line", "barcode", "qr"].includes(value.kind)
      ? { kind: value.kind as "text" }
      : null;
  } catch {
    return null;
  }
}

/** Centre an element on a point (mm), kept inside the label. */
export function placeAt<T extends LabelElement>(
  element: T,
  point: { xMm: number; yMm: number },
  label: { widthMm: number; heightMm: number },
): T {
  const clamp = (v: number, max: number) => Math.round(Math.min(Math.max(0, v), Math.max(0, max)) * 2) / 2;
  return {
    ...element,
    xMm: clamp(point.xMm - element.widthMm / 2, label.widthMm - element.widthMm),
    yMm: clamp(point.yMm - element.heightMm / 2, label.heightMm - element.heightMm),
  };
}
