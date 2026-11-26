"use client";

import { useRef, useState } from "react";
import { createImageElement } from "@/domain/template";
import { useAssets } from "@/state/assetsStore";
import { useEditor } from "@/state/editorStore";
import { Button, IconButton } from "@/components/ui/controls";
import { EmptyState, Section } from "@/components/ui/fields";

interface PendingAsset {
  name: string;
  mime: string;
  dataUrl: string;
}

/** Read image files as data URLs (FileReader), skipping non-image files. */
async function readImageDataUrls(files: ReadonlyArray<File>): Promise<PendingAsset[]> {
  const uploads: PendingAsset[] = [];
  for (const file of files) {
    if (!file.type.startsWith("image/")) continue;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error ?? new Error(`Could not read ${file.name}`));
      reader.readAsDataURL(file);
    });
    uploads.push({ name: file.name, mime: file.type, dataUrl });
  }
  return uploads;
}

export function AssetsPanel() {
  const assets = useAssets((s) => s.assets);
  const hasDraft = useEditor((s) => s.draft !== null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const uploadFiles = async (files: ReadonlyArray<File>) => {
    try {
      const uploads = await readImageDataUrls(files);
      for (const upload of uploads) {
        await useAssets.getState().addAsset(upload);
      }
      const skipped = files.length - uploads.length;
      setNotice(
        skipped > 0 ? `Skipped ${skipped} non-image file${skipped === 1 ? "" : "s"}.` : null,
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not read the selected files.");
    }
  };

  return (
    <div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length > 0) void uploadFiles(Array.from(files));
          e.target.value = "";
        }}
      />

      <Section title="Images">
        <Button
          size="sm"
          variant="primary"
          className="w-full"
          onClick={() => fileInputRef.current?.click()}
        >
          Upload images…
        </Button>
        {!hasDraft ? (
          <p className="text-[11px] text-[var(--color-warning)]">
            Open or create a template first — clicking an image places it on the label.
          </p>
        ) : (
          <p className="text-[11px] text-[var(--color-ink-faint)]">
            Click an image to place it on the active template.
          </p>
        )}
        {notice ? <p className="text-[11px] text-[var(--color-warning)]">{notice}</p> : null}
      </Section>

      <Section title="Asset library">
        {assets.length === 0 ? (
          <EmptyState
            title="No images yet"
            description="Upload a logo, pictogram or photo to place it on labels."
            action={
              <Button size="sm" onClick={() => fileInputRef.current?.click()}>
                Upload images…
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {assets
              .slice()
              .reverse()
              .map((asset) => (
                <div
                  key={asset.id}
                  className="group relative rounded-md border border-[var(--color-edge)] bg-[var(--color-panel-2)] p-1.5"
                >
                  <button
                    type="button"
                    disabled={!hasDraft}
                    title={hasDraft ? "Place on label" : "Open a template first"}
                    onClick={() => {
                      useEditor
                        .getState()
                        .addElement(
                          createImageElement({
                            src: asset.dataUrl,
                            assetId: asset.id,
                            name: asset.name,
                          }),
                          { select: true },
                        );
                    }}
                    className="block w-full disabled:cursor-not-allowed"
                  >
                    <img
                      src={asset.dataUrl}
                      alt={asset.name}
                      className="h-20 w-full rounded bg-white object-contain"
                    />
                    <span
                      className="mt-1 block truncate text-[11px] text-[var(--color-ink-dim)]"
                      title={asset.name}
                    >
                      {asset.name}
                    </span>
                  </button>
                  <IconButton
                    label={`Delete ${asset.name}`}
                    className="absolute right-1 top-1 bg-[var(--color-panel)]/80"
                    onClick={() => {
                      void useAssets.getState().removeAsset(asset.id);
                    }}
                  >
                    <span aria-hidden="true" className="text-[12px] leading-none">
                      ×
                    </span>
                  </IconButton>
                </div>
              ))}
          </div>
        )}
      </Section>
    </div>
  );
}
