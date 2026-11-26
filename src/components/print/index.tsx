"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BindingContext } from "@/domain/binding";
import type { LabelTemplate } from "@/domain/template";
import { SCREEN_PX_PER_MM } from "@/domain/units";
import { useJob } from "@/state/jobStore";
import { addCurrentJobToQueue, usePrint } from "@/state/printStore";
import { currentPreview } from "@/state/selectors";
import { useTemplateStore } from "@/state/templateStore";
import { useSettings } from "@/state/settingsStore";
import { LabelSvg } from "@/render/LabelSvg";
import { Button, Spinner } from "@/components/ui/controls";
import { EmptyState, NumberField, SelectField } from "@/components/ui/fields";
import { DataRow, Modal } from "@/components/ui/overlay";

/** Trim millimetre values for display: 62 → "62", 62.5 → "62.5". */
const fmtMm = (mm: number): string =>
  Number.isInteger(mm) ? String(mm) : mm.toFixed(2).replace(/\.?0+$/, "");

/** Failure text of a print result (set by providers and local prepare checks). */
function failureDetail(result: { ok: boolean; detail?: string } | null): string | null {
  if (!result || result.ok) return null;
  return result.detail ?? "Print failed";
}

/**
 * Modal print preview driven by the print store.
 *
 * The left pane shows the label at true physical size when it fits, scaled
 * down to fit when it does not; the right column separates the packed quantity (a value
 * printed ON the label, optional) from copies (how many identical physical
 * labels to produce).
 */
export function PrintPreviewDialog() {
  const previewOpen = usePrint((s) => s.previewOpen);
  const setPreviewOpen = usePrint((s) => s.setPreviewOpen);
  const status = usePrint((s) => s.status);
  const lastResult = usePrint((s) => s.lastResult);

  // Whole-store subscriptions keep the derived preview in sync while open.
  const job = useJob();
  const templateStore = useTemplateStore();

  const preview = currentPreview();
  const failure = failureDetail(lastResult);
  const selectedTemplateId = job.templateId ?? templateStore.activeId;

  const close = useCallback(() => setPreviewOpen(false), [setPreviewOpen]);
  const handlePrint = async () => {
    const result = await usePrint.getState().printCurrent("browser");
    if (result.ok) {
      close();
      if (useSettings.getState().settings.afterPrint === "clear-and-focus-sku") {
        window.setTimeout(() => document.getElementById("sku-input")?.focus(), 0);
      }
    }
  };

  return (
    <Modal open={previewOpen} title="Print preview" onClose={close} width="880px"
      footer={
        <>
          {status === "printing" ? (
            <div className="mr-auto flex items-center gap-2 text-xs text-[var(--color-ink-dim)]">
              <Spinner /> Preparing print…
            </div>
          ) : null}
          <Button variant="ghost" onClick={close}>
            Close
          </Button>
          {preview ? (
            <>
              <Button
                onClick={() => addCurrentJobToQueue()}
                disabled={status === "printing"}
              >
                Add to queue
              </Button>
              <Button
                onClick={() => void usePrint.getState().printCurrent("pdf")}
                disabled={status === "printing"}
              >
                Export PDF
              </Button>
              <Button
                variant="primary"
                onClick={() => void handlePrint()}
                disabled={status === "printing"}
              >
                Print
              </Button>
            </>
          ) : null}
        </>
      }
    >
      {preview ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-[1fr_288px]">
          <PreviewStage template={preview.template} context={preview.context} />

          <div className="flex flex-col gap-3">
            <div className="rounded-lg border border-[var(--color-edge)] bg-[var(--color-panel-2)] px-3 py-2">
              <DataRow
                label="Product"
                value={
                  <>
                    <span className="font-medium">{preview.product.sku}</span>
                    {preview.product.description ? (
                      <span className="text-[var(--color-ink-faint)]">
                        {" "}
                        · {preview.product.description}
                      </span>
                    ) : null}
                  </>
                }
              />
              <DataRow
                label="Packed Qty (on label)"
                muted={preview.runtime.quantity === undefined}
                value={preview.runtime.quantity !== undefined ? preview.runtime.quantity : "—"}
              />
              <DataRow label="Template" value={preview.template.name} />
              <DataRow
                label="Label"
                value={`${fmtMm(preview.template.widthMm)} × ${fmtMm(preview.template.heightMm)} mm`}
              />
              <DataRow
                label="Copies (print count)"
                value={
                  <NumberField
                    label="Copies to print"
                    value={job.copies}
                    onValueChange={(v) => job.setCopies(v ?? 1)}
                    min={1}
                    step={1}
                    wrapClassName="w-[72px] [&>div:first-child]:sr-only"
                    className="text-right"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handlePrint();
                      }
                    }}
                  />
                }
              />
              <DataRow label="Total labels" value={preview.copies} />
            </div>

            <SelectField
              label="Template"
              options={templateStore.templates.map((t) => ({ value: t.id, label: t.name }))}
              value={selectedTemplateId ?? ""}
              onChange={(e) => job.setTemplate(e.target.value)}
            />

            {failure ? (
              <div
                role="alert"
                className="rounded-md border border-[var(--color-danger)]/35 bg-[var(--color-danger)]/10 px-3 py-2 text-xs text-[var(--color-danger)]"
              >
                {failure}
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <EmptyState
          title="Load a product to preview"
          description="Scan or enter an SKU to prepare a label."
        />
      )}
    </Modal>
  );
}

/** Room around the label inside the stage, plus the caption below it. */
const STAGE_PAD_X = 48;
const STAGE_PAD_Y = 48 + 32;

/**
 * The label at actual size when it fits the stage; otherwise scaled down to
 * fit, so the whole label is always visible.
 */
function PreviewStage({ template, context }: { template: LabelTemplate; context: BindingContext }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setRoom({ w: el.clientWidth - STAGE_PAD_X, h: el.clientHeight - STAGE_PAD_Y });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const widthPx = template.widthMm * SCREEN_PX_PER_MM;
  const heightPx = template.heightMm * SCREEN_PX_PER_MM;
  const scale = room ? Math.min(1, room.w / widthPx, room.h / heightPx) : 1;
  const percent = Math.round(scale * 100);
  const size = `${fmtMm(template.widthMm)} × ${fmtMm(template.heightMm)} mm`;

  return (
    <div
      ref={stageRef}
      className="flex h-[440px] items-center justify-center overflow-hidden rounded-lg border border-[var(--color-edge)] bg-[var(--color-panel-2)]"
    >
      <div className="flex flex-col items-center gap-3" style={{ visibility: room ? "visible" : "hidden" }}>
        <div className="label-shadow bg-white">
          <LabelSvg
            template={template}
            context={context}
            mode="print"
            svgProps={{ className: "block", width: widthPx * scale, height: heightPx * scale }}
          />
        </div>
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--color-ink-faint)]">
          {percent >= 100 ? `Actual size · ${size}` : `Scaled to ${percent}% · ${size}`}
        </p>
      </div>
    </div>
  );
}
