"use client";

import { useRef, useState } from "react";
import type {
  BarcodeElement,
  BarcodeSymbology,
  ImageElement,
  LabelElement,
  LineElement,
  QrCodeElement,
  RectangleElement,
  TextElement,
} from "@/domain/template";
import { Button } from "@/components/ui/controls";
import {
  NumberField,
  Section,
  SelectField,
  TextField,
  TextAreaView,
  FieldLabel,
} from "@/components/ui/fields";
import { useEditor } from "@/state/editorStore";
import { useAssets } from "@/state/assetsStore";
import { PNG_JPG_ACCEPT, readPngOrJpg } from "@/components/ui/imageFiles";
import {
  BINDABLE_FIELDS_DATALIST_ID,
  ColorField,
  coalesce,
  ToggleRow,
  useBindableFields,
} from "./fields";

const BINDING_HELPERS = [
  '{{joinOptions option1 option2 option3 separator=" / "}}',
  "{{upper sku}}",
  '{{default option1 "n/a"}}',
];

const symbologyOptions = [
  { value: "code128", label: "Code 128" },
  { value: "code39", label: "Code 39" },
  { value: "ean13", label: "EAN-13" },
];

const eccOptions = [
  { value: "L", label: "L — 7%" },
  { value: "M", label: "M — 15%" },
  { value: "Q", label: "Q — 25%" },
  { value: "H", label: "H — 30%" },
];

const fitOptions = [
  { value: "contain", label: "Contain" },
  { value: "cover", label: "Cover" },
  { value: "stretch", label: "Stretch" },
];

/** Type-specific content editor (text bindings, barcode/QR data, image, shapes). */
export function ContentSection({
  element,
  locked,
}: {
  element: LabelElement;
  locked: boolean;
}) {
  switch (element.type) {
    case "text":
      return <TextContent element={element} locked={locked} />;
    case "barcode":
      return <BarcodeContent element={element} locked={locked} />;
    case "qrcode":
      return <QrContent element={element} locked={locked} />;
    case "image":
      return <ImageContent element={element} locked={locked} />;
    case "rectangle":
      return <RectangleContent element={element} locked={locked} />;
    case "line":
      return <LineContent element={element} locked={locked} />;
  }
}

function TextContent({
  element,
  locked,
}: {
  element: TextElement;
  locked: boolean;
}) {
  const updateTextContent = useEditor((s) => s.updateTextContent);
  const fields = useBindableFields();
  const [insert, setInsert] = useState("");
  return (
    <Section title="Content">
      <fieldset disabled={locked} className="min-w-0 space-y-2 disabled:opacity-50">
        <TextAreaView
          label="Content"
          rows={5}
          mono
          value={element.content}
          placeholder="Static text or {{bindings}}"
          onChange={(v) =>
            updateTextContent(element.id, v, coalesce(`content:${element.id}`))
          }
        />
        <SelectField
          label="Insert binding"
          value={insert}
          options={[
            { value: "", label: "Choose a field…" },
            ...fields.map((f) => ({ value: f, label: f })),
          ]}
          onChange={(e) => {
            const field = e.target.value;
            setInsert("");
            if (field !== "") {
              updateTextContent(element.id, `${element.content}{{${field}}}`);
            }
          }}
        />
        <div>
          <FieldLabel>Helpers</FieldLabel>
          <div className="flex flex-col items-stretch gap-1">
            {BINDING_HELPERS.map((snippet) => (
              <Button
                key={snippet}
                size="sm"
                variant="ghost"
                title={`Insert ${snippet}`}
                className="h-auto whitespace-normal py-1 text-left font-mono text-[11px]"
                onClick={() => updateTextContent(element.id, `${element.content}${snippet}`)}
              >
                {snippet}
              </Button>
            ))}
          </div>
        </div>
      </fieldset>
    </Section>
  );
}

function BarcodeContent({
  element,
  locked,
}: {
  element: BarcodeElement;
  locked: boolean;
}) {
  const updateElement = useEditor((s) => s.updateElement);
  return (
    <Section title="Content">
      <fieldset disabled={locked} className="min-w-0 space-y-2 disabled:opacity-50">
        <SelectField
          label="Symbology"
          value={element.symbology}
          options={symbologyOptions}
          onChange={(e) =>
            updateElement<BarcodeElement>(element.id, {
              symbology: e.target.value as BarcodeSymbology,
            })
          }
        />
        <TextField
          label="Content binding"
          className="font-mono"
          list={BINDABLE_FIELDS_DATALIST_ID}
          value={element.content}
          placeholder="{{sku}}"
          spellCheck={false}
          onChange={(e) =>
            updateElement<BarcodeElement>(
              element.id,
              { content: e.target.value },
              coalesce(`content:${element.id}`),
            )
          }
        />
        <ToggleRow
          label="Show text"
          checked={element.showText}
          disabled={locked}
          onChange={(v) =>
            updateElement<BarcodeElement>(element.id, { showText: v })
          }
        />
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Quiet zone"
            suffix="mod"
            step={1}
            min={0}
            value={element.quietZoneModules}
            onValueChange={(v) => {
              if (v !== undefined) {
                updateElement<BarcodeElement>(
                  element.id,
                  { quietZoneModules: v },
                  coalesce(`barcode.quiet:${element.id}`),
                );
              }
            }}
          />
          <NumberField
            label="Font size"
            suffix="pt"
            step={0.5}
            min={1}
            value={element.fontSizePt}
            onValueChange={(v) => {
              if (v !== undefined) {
                updateElement<BarcodeElement>(
                  element.id,
                  { fontSizePt: v },
                  coalesce(`barcode.font:${element.id}`),
                );
              }
            }}
          />
        </div>
      </fieldset>
    </Section>
  );
}

function QrContent({
  element,
  locked,
}: {
  element: QrCodeElement;
  locked: boolean;
}) {
  const updateElement = useEditor((s) => s.updateElement);
  return (
    <Section title="Content">
      <fieldset disabled={locked} className="min-w-0 space-y-2 disabled:opacity-50">
        <TextField
          label="Content"
          className="font-mono"
          list={BINDABLE_FIELDS_DATALIST_ID}
          value={element.content}
          placeholder="{{sku}}"
          spellCheck={false}
          onChange={(e) =>
            updateElement<QrCodeElement>(
              element.id,
              { content: e.target.value },
              coalesce(`content:${element.id}`),
            )
          }
        />
        <div className="grid grid-cols-2 gap-2">
          <SelectField
            label="Error correction"
            value={element.ecc}
            options={eccOptions}
            onChange={(e) =>
              updateElement<QrCodeElement>(element.id, {
                ecc: e.target.value as QrCodeElement["ecc"],
              })
            }
          />
          <NumberField
            label="Quiet zone"
            suffix="mod"
            step={1}
            min={0}
            value={element.quietModules}
            onValueChange={(v) => {
              if (v !== undefined) {
                updateElement<QrCodeElement>(
                  element.id,
                  { quietModules: v },
                  coalesce(`qr.quiet:${element.id}`),
                );
              }
            }}
          />
        </div>
      </fieldset>
    </Section>
  );
}

function ImageContent({
  element,
  locked,
}: {
  element: ImageElement;
  locked: boolean;
}) {
  const updateElement = useEditor((s) => s.updateElement);
  const assets = useAssets((s) => s.assets);
  const asset = element.assetId
    ? assets.find((a) => a.id === element.assetId)
    : undefined;
  const previewSrc = asset?.dataUrl ?? element.src;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const replaceWithFile = async (file: File) => {
    const image = await readPngOrJpg(file);
    const added = await useAssets
      .getState()
      .addAsset({ name: image.name, mime: image.mime, dataUrl: image.dataUrl });
    updateElement<ImageElement>(element.id, { assetId: added.id, src: added.dataUrl });
  };

  return (
    <Section title="Content">
      <input
        ref={fileInputRef}
        type="file"
        accept={PNG_JPG_ACCEPT}
        aria-label="Upload replacement PNG or JPG image"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setUploadError(null);
          setUploading(true);
          replaceWithFile(file)
            .catch((err: unknown) =>
              setUploadError(err instanceof Error ? err.message : "Could not add the image."),
            )
            .finally(() => setUploading(false));
        }}
      />
      <fieldset disabled={locked} className="min-w-0 space-y-2 disabled:opacity-50">
        {previewSrc !== "" ? (
          <img
            src={previewSrc}
            alt="Image source preview"
            className="h-20 w-full rounded-md border border-[var(--color-edge)] bg-[var(--color-panel-2)] object-contain"
          />
        ) : (
          <div className="flex h-20 w-full items-center justify-center rounded-md border border-dashed border-[var(--color-edge)] text-[11px] text-[var(--color-ink-faint)]">
            No image source
          </div>
        )}
        <Button
          size="sm"
          className="w-full"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading ? "Adding…" : previewSrc !== "" ? "Replace image…" : "Upload PNG/JPG…"}
        </Button>
        {uploadError ? (
          <p role="alert" className="text-[11px] text-[var(--color-danger)]">
            {uploadError}
          </p>
        ) : null}
        <SelectField
          label="Asset"
          value={element.assetId ?? ""}
          options={[
            { value: "", label: "Use source below" },
            ...assets.map((a) => ({ value: a.id, label: a.name })),
          ]}
          onChange={(e) => {
            const next = assets.find((a) => a.id === e.target.value);
            if (next) {
              updateElement<ImageElement>(element.id, {
                assetId: next.id,
                src: next.dataUrl,
              });
            } else {
              updateElement<ImageElement>(element.id, { assetId: null });
            }
          }}
        />
        <TextField
          label="Source (data URL)"
          className="font-mono"
          value={element.src}
          placeholder="data:image/png;base64,…"
          spellCheck={false}
          onChange={(e) =>
            updateElement<ImageElement>(
              element.id,
              { src: e.target.value, assetId: null },
              coalesce(`img.src:${element.id}`),
            )
          }
        />
        <SelectField
          label="Fit"
          value={element.fit}
          options={fitOptions}
          onChange={(e) =>
            updateElement<ImageElement>(element.id, {
              fit: e.target.value as ImageElement["fit"],
            })
          }
        />
      </fieldset>
    </Section>
  );
}

function RectangleContent({
  element,
  locked,
}: {
  element: RectangleElement;
  locked: boolean;
}) {
  const updateElement = useEditor((s) => s.updateElement);
  return (
    <Section title="Content">
      <fieldset disabled={locked} className="min-w-0 space-y-2 disabled:opacity-50">
        <ColorField
          label="Fill"
          value={element.fill}
          clearable
          onChange={(v) =>
            updateElement<RectangleElement>(
              element.id,
              { fill: v },
              coalesce(`rect.fill:${element.id}`),
            )
          }
        />
        <ColorField
          label="Stroke"
          value={element.stroke}
          clearable
          onChange={(v) =>
            updateElement<RectangleElement>(
              element.id,
              { stroke: v },
              coalesce(`rect.stroke:${element.id}`),
            )
          }
        />
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Stroke width"
            suffix="mm"
            step={0.1}
            min={0}
            value={element.strokeWidthMm}
            onValueChange={(v) => {
              if (v !== undefined) {
                updateElement<RectangleElement>(
                  element.id,
                  { strokeWidthMm: v },
                  coalesce(`rect.strokeWidth:${element.id}`),
                );
              }
            }}
          />
          <NumberField
            label="Corner radius"
            suffix="mm"
            step={0.5}
            min={0}
            value={element.cornerRadiusMm}
            onValueChange={(v) => {
              if (v !== undefined) {
                updateElement<RectangleElement>(
                  element.id,
                  { cornerRadiusMm: v },
                  coalesce(`rect.radius:${element.id}`),
                );
              }
            }}
          />
        </div>
      </fieldset>
    </Section>
  );
}

function LineContent({
  element,
  locked,
}: {
  element: LineElement;
  locked: boolean;
}) {
  const updateElement = useEditor((s) => s.updateElement);
  return (
    <Section title="Content">
      <fieldset disabled={locked} className="min-w-0 space-y-2 disabled:opacity-50">
        <ColorField
          label="Stroke"
          value={element.stroke}
          onChange={(v) =>
            updateElement<LineElement>(
              element.id,
              { stroke: v ?? "#000000" },
              coalesce(`line.stroke:${element.id}`),
            )
          }
        />
        <NumberField
          label="Stroke width"
          suffix="mm"
          step={0.1}
          min={0}
          value={element.strokeWidthMm}
          onValueChange={(v) => {
            if (v !== undefined) {
              updateElement<LineElement>(
                element.id,
                { strokeWidthMm: v },
                coalesce(`line.strokeWidth:${element.id}`),
              );
            }
          }}
        />
        <ToggleRow
          label="Dashed"
          checked={element.dashed}
          disabled={locked}
          onChange={(v) => updateElement<LineElement>(element.id, { dashed: v })}
        />
      </fieldset>
    </Section>
  );
}
