"use client";

import { createImageElement, type LabelElement } from "@/domain/template";
import { useRef, useState } from "react";
import { imageBoxForTemplate } from "@/domain/imageBox";
import { useAssets } from "@/state/assetsStore";
import { useEditor } from "@/state/editorStore";
import { PNG_JPG_ACCEPT, readPngOrJpg } from "@/components/ui/imageFiles";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Section } from "@/components/ui/fields";
import {
  INSERT_MIME,
  createInsertable,
  type InsertPayload,
} from "@/components/editor/insertables";

const SHAPES: ReadonlyArray<{ kind: Exclude<InsertPayload["kind"], "binding">; label: string; icon: IconName }> = [
  { kind: "text", label: "Text", icon: "text" },
  { kind: "barcode", label: "Barcode", icon: "barcode" },
  { kind: "qr", label: "QR code", icon: "qr" },
  { kind: "rectangle", label: "Box", icon: "rectangle" },
  { kind: "line", label: "Line", icon: "line" },
];

/** Make a palette entry draggable onto the canvas. */
const dragProps = (payload: InsertPayload) => ({
  draggable: true,
  onDragStart: (e: React.DragEvent) => {
    e.dataTransfer.setData(INSERT_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "copy";
  },
});

const insert = (element: LabelElement) => {
  useEditor.getState().addElement(element, { select: true });
};

/** Product/runtime/system fields a text element can bind to. */
const BINDINGS: ReadonlyArray<{ field: string; label: string; note?: string }> = [
  { field: "sku", label: "SKU" },
  { field: "description", label: "Description" },
  { field: "option1", label: "Option 1" },
  { field: "option2", label: "Option 2" },
  { field: "option3", label: "Option 3" },
  { field: "quantity", label: "Packed Qty", note: "hidden when unset" },
  { field: "date", label: "Date" },
  { field: "time", label: "Time" },
];

/**
 * Add an uploaded PNG/JPG to the asset library (so it can be reused) and
 * place it on the active template at its natural aspect ratio.
 */
async function insertUploadedImage(file: File): Promise<void> {
  const image = await readPngOrJpg(file);
  const asset = await useAssets
    .getState()
    .addAsset({ name: image.name, mime: image.mime, dataUrl: image.dataUrl });
  const draft = useEditor.getState().draft;
  if (!draft) return;
  insert(
    createImageElement({
      src: asset.dataUrl,
      assetId: asset.id,
      name: asset.name,
      ...imageBoxForTemplate(image.widthPx, image.heightPx, draft),
    }),
  );
}

export function ElementsPanel() {
  const hasDraft = useEditor((s) => s.draft !== null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  return (
    <div>
      <input
        ref={imageInputRef}
        type="file"
        accept={PNG_JPG_ACCEPT}
        aria-label="Upload PNG or JPG image"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setImageError(null);
          setUploading(true);
          insertUploadedImage(file)
            .catch((err: unknown) =>
              setImageError(err instanceof Error ? err.message : "Could not add the image."),
            )
            .finally(() => setUploading(false));
        }}
      />
      <Section title="Add to label">
        <div className="insert-grid">
          {SHAPES.map((shape) => (
            <button
              key={shape.kind}
              type="button"
              className="insert-tile"
              disabled={!hasDraft}
              title={`Click to add, or drag onto the label`}
              onClick={() => insert(createInsertable({ kind: shape.kind }))}
              {...dragProps({ kind: shape.kind })}
            >
              <Icon name={shape.icon} width={22} height={22} />
              <span>{shape.label}</span>
            </button>
          ))}
          <button
            type="button"
            className="insert-tile"
            disabled={!hasDraft || uploading}
            title="Upload a PNG or JPG and place it on the label"
            onClick={() => imageInputRef.current?.click()}
          >
            <Icon name="image" width={22} height={22} />
            <span>{uploading ? "Adding…" : "Image…"}</span>
          </button>
        </div>
        <p className="text-[11px] text-[var(--color-ink-faint)]">
          Click to add, or drag onto the label to place it. Barcodes and QR codes start
          showing the SKU. Uploaded images are kept under Images for reuse.
        </p>
        {imageError ? (
          <p role="alert" className="text-[11px] text-[var(--color-danger)]">
            {imageError}
          </p>
        ) : null}
        {!hasDraft ? (
          <p className="text-[11px] text-[var(--color-warning)]">
            Open or create a template first — elements insert into the active template.
          </p>
        ) : null}
      </Section>

      <Section title="Data binding">
        <p className="text-[11px] text-[var(--color-ink-faint)]">
          Text that fills in from the scanned product. Click to add, or drag onto the label.
        </p>
        {BINDINGS.map((binding) => (
          <button
            key={binding.field}
            type="button"
            disabled={!hasDraft}
            title="Click to add, or drag onto the label"
            onClick={() => insert(createInsertable({ kind: "binding", field: binding.field, name: binding.label }))}
            {...dragProps({ kind: "binding", field: binding.field, name: binding.label })}
            className="flex w-full items-baseline justify-between gap-2 rounded-md border border-[var(--color-edge)] bg-[var(--color-panel-2)] px-2 py-1.5 text-left transition-colors hover:border-[var(--color-edge-strong)] hover:bg-[var(--color-panel-3)] disabled:pointer-events-none disabled:opacity-40"
          >
            <span className="min-w-0">
              <span className="block truncate text-[12px] text-[var(--color-ink)]">
                {binding.label}
              </span>
              {binding.note ? (
                <span className="block text-[11px] text-[var(--color-ink-faint)]">
                  {binding.note}
                </span>
              ) : null}
            </span>
            <span className="shrink-0 font-mono text-[11px] text-[var(--color-accent-strong)]">
              {`{{${binding.field}}}`}
            </span>
          </button>
        ))}
      </Section>
    </div>
  );
}
