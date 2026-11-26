"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { AfterPrintBehaviour } from "@/domain/settings";
import { Button, Toggle } from "@/components/ui/controls";
import { NumberField, SelectField, TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/overlay";
import { IssueList } from "@/components/panels/shared";
import { playCue } from "@/components/ui/sound";
import { getStorage, requestPersistentStorage } from "@/state/bootstrap";
import { useSettings } from "@/state/settingsStore";
import { useTemplateStore } from "@/state/templateStore";
import { useUi } from "@/state/uiStore";
import { backupFileName, createBackup, restoreBackup, type RestoreReport } from "@/storage";

type Tab = "workflow" | "scanner" | "printer" | "data";

const TABS: ReadonlyArray<{ id: Tab; label: string }> = [
  { id: "workflow", label: "Workflow" },
  { id: "scanner", label: "Scanner" },
  { id: "printer", label: "Printer" },
  { id: "data", label: "Data & backups" },
];

const AFTER_PRINT_OPTIONS: ReadonlyArray<{ value: AfterPrintBehaviour; label: string }> = [
  { value: "clear-and-focus-sku", label: "Clear the product and return to the SKU box" },
  { value: "keep-product", label: "Keep the product, clear the quantity" },
  { value: "keep-product-and-quantity", label: "Keep the product and the quantity" },
];

export function SettingsDialog() {
  const open = useUi((s) => s.settingsOpen);
  const close = useCallback(() => useUi.getState().setSettingsOpen(false), []);
  return (
    <Modal open={open} title="Settings" onClose={close} width="640px">
      <SettingsBody />
    </Modal>
  );
}

/** Mounted only while open so tab and restore state reset each time. */
function SettingsBody() {
  const [tab, setTab] = useState<Tab>("workflow");
  return (
    <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-5">
      <nav aria-label="Settings sections" className="space-y-0.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => setTab(t.id)}
            className={`block w-full rounded-lg px-3 py-2 text-left text-[12px] font-semibold transition-colors ${
              tab === t.id
                ? "bg-[#e7f4ef] text-[var(--color-accent-strong)]"
                : "text-[var(--color-ink-dim)] hover:bg-[var(--color-panel-2)] hover:text-[var(--color-ink)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <div className="min-h-[320px] space-y-4">
        {tab === "workflow" ? <WorkflowSettings /> : null}
        {tab === "scanner" ? <ScannerSettings /> : null}
        {tab === "printer" ? <PrinterSettings /> : null}
        {tab === "data" ? <DataSettings /> : null}
      </div>
    </div>
  );
}

function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[var(--color-edge)] py-3 last:border-b-0">
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-[var(--color-ink)]">{title}</div>
        {hint ? <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-ink-dim)]">{hint}</p> : null}
      </div>
      <div className="shrink-0 pt-0.5">{children}</div>
    </div>
  );
}

function WorkflowSettings() {
  const settings = useSettings((s) => s.settings);
  const templates = useTemplateStore((s) => s.templates);
  const update = (patch: Partial<typeof settings>) => useSettings.getState().update(patch);
  return (
    <div>
      <Row
        title="Preview before printing"
        hint="Off: Print and Enter in the quantity box send the label straight to the printer. On: a preview opens first (one extra click per label)."
      >
        <Toggle
          label="Preview before printing"
          checked={settings.showPrintPreviewBeforePrint}
          onChange={(v) => update({ showPrintPreviewBeforePrint: v })}
        />
      </Row>
      <div className="border-b border-[var(--color-edge)] py-3">
        <SelectField
          label="After a label prints"
          options={AFTER_PRINT_OPTIONS}
          value={settings.afterPrint}
          onChange={(e) => update({ afterPrint: e.target.value as AfterPrintBehaviour })}
        />
      </div>
      <Row
        title="Focus the quantity box after a scan"
        hint="Off: focus stays in the SKU box, so scan → scan → scan works without touching the keyboard."
      >
        <Toggle
          label="Focus the quantity box after a scan"
          checked={settings.focusQuantityAfterLoad}
          onChange={(v) => update({ focusQuantityAfterLoad: v })}
        />
      </Row>
      <Row
        title="Keep the packed quantity between scans"
        hint="Useful when a run of different products all have the same pack size."
      >
        <Toggle
          label="Keep the packed quantity between scans"
          checked={settings.rememberQuantity}
          onChange={(v) => update({ rememberQuantity: v })}
        />
      </Row>
      <div className="py-3">
        <SelectField
          label="Default template"
          hint="Used when the app opens"
          options={[
            { value: "", label: "Last used" },
            ...templates.map((t) => ({ value: t.id, label: `${t.name} · ${t.widthMm} × ${t.heightMm} mm` })),
          ]}
          value={settings.defaultTemplateId ?? ""}
          onChange={(e) => update({ defaultTemplateId: e.target.value || null })}
        />
      </div>
    </div>
  );
}

function ScannerSettings() {
  const settings = useSettings((s) => s.settings);
  const update = (patch: Partial<typeof settings>) => useSettings.getState().update(patch);
  return (
    <div>
      <Row
        title="Tab finishes a scan"
        hint="Most scanners send Enter after the barcode; some send Tab. With this on, Tab in a non-empty SKU box loads the product instead of moving focus."
      >
        <Toggle
          label="Tab finishes a scan"
          checked={settings.scannerTabSubmits}
          onChange={(v) => update({ scannerTabSubmits: v })}
        />
      </Row>
      <Row
        title="Sounds"
        hint="A short beep for each good scan, a low buzz for an unknown SKU, and a chime when a label prints. Useful when eyes are on the box, not the screen."
      >
        <Toggle
          label="Sounds"
          checked={settings.sounds}
          onChange={(v) => update({ sounds: v })}
        />
      </Row>
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-edge)] pb-3">
        <Button size="sm" variant="ghost" onClick={() => playCue("scan-ok", true)}>Play scan</Button>
        <Button size="sm" variant="ghost" onClick={() => playCue("scan-error", true)}>Play unknown SKU</Button>
        <Button size="sm" variant="ghost" onClick={() => playCue("printed", true)}>Play printed</Button>
      </div>
      <div className="grid grid-cols-2 gap-3 py-3">
        <TextField
          label="Prefix to remove"
          hint="optional"
          placeholder="e.g. ]C1"
          value={settings.scannerPrefix}
          maxLength={16}
          spellCheck={false}
          onChange={(e) => update({ scannerPrefix: e.target.value })}
        />
        <TextField
          label="Suffix to remove"
          hint="optional"
          placeholder="e.g. *"
          value={settings.scannerSuffix}
          maxLength={16}
          spellCheck={false}
          onChange={(e) => update({ scannerSuffix: e.target.value })}
        />
      </div>
      <p className="text-[11px] leading-snug text-[var(--color-ink-dim)]">
        Some scanners add symbology identifiers or wrapper characters around the code (Code 39
        often arrives as <code className="font-mono">*SKU*</code>). Anything entered here is removed from a scan
        before the SKU is looked up. Typed entries without them are unaffected. SKU matching
        already ignores case and surrounding spaces.
      </p>
    </div>
  );
}

function PrinterSettings() {
  const margins = useSettings((s) => s.settings.printerMarginMm);
  const setMargin = (side: keyof typeof margins, value: number | undefined) =>
    useSettings.getState().update({
      printerMarginMm: { ...margins, [side]: Math.max(0, value ?? 0) },
    });
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-[13px] font-semibold text-[var(--color-ink)]">Non-printable edge</h3>
        <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-ink-dim)]">
          Most label printers can&apos;t print right to the edge of the stock. Enter the unprintable
          strip on each side and the canvas shows it as an orange guide so designs stay clear of it.
          This does not change the printed page size.
        </p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {(["top", "right", "bottom", "left"] as const).map((side) => (
            <NumberField
              key={side}
              label={side}
              suffix="mm"
              min={0}
              step={0.5}
              value={margins[side]}
              onValueChange={(v) => setMargin(side, v)}
            />
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-[var(--color-edge)] bg-[var(--color-panel-2)] p-3">
        <h3 className="text-[13px] font-semibold text-[var(--color-ink)]">Printing without the dialog</h3>
        <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-ink-dim)]">
          Labelmaker prints through the browser, which normally shows its print dialog for every
          label. For a dedicated label station, set it up once so labels go straight to the printer:
        </p>
        <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[11px] leading-snug text-[var(--color-ink-dim)]">
          <li>Make the label printer the <strong>default printer</strong> in the operating system.</li>
          <li>
            Print one label normally and, in the dialog, set paper size to the label size, margins to
            none and scale to 100% (&ldquo;actual size&rdquo;). Save this as the printer&apos;s default
            in the OS printer settings too.
          </li>
          <li>
            <strong>Chrome or Edge:</strong> start the browser with the <code className="font-mono">--kiosk-printing</code>{" "}
            flag (add it to the end of the shortcut&apos;s Target). Printing then goes to the default
            printer with no dialog.
            <br />
            <strong>Firefox:</strong> in <code className="font-mono">about:config</code> set{" "}
            <code className="font-mono">print.always_print_silent</code> to <code className="font-mono">true</code>.
          </li>
          <li>Turn off <em>Preview before printing</em> in the Workflow tab.</li>
        </ol>
        <p className="mt-2 text-[11px] leading-snug text-[var(--color-ink-faint)]">
          A print queue with several label sizes prints as one run per size, so the dialog (if shown)
          appears once per size. PDF export puts every size in one file.
        </p>
      </div>
    </div>
  );
}

function DataSettings() {
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [usage, setUsage] = useState<string | null>(null);
  const [busy, setBusy] = useState<"backup" | "restore" | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [pendingFile, setPendingFile] = useState<{ name: string; text: string } | null>(null);
  const [report, setReport] = useState<RestoreReport | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const nav = typeof navigator !== "undefined" ? navigator.storage : undefined;
    void nav?.persisted?.().then((p) => { if (active) setPersisted(p); }).catch(() => {});
    void nav?.estimate?.().then((e) => {
      if (!active || !e.usage) return;
      const mb = e.usage / (1024 * 1024);
      setUsage(mb < 1 ? `${Math.round(e.usage / 1024)} KB` : `${mb.toFixed(1)} MB`);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const downloadBackup = async () => {
    setBusy("backup");
    setMessage(null);
    try {
      const backup = await createBackup(getStorage());
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = backupFileName(backup.exportedAt);
      anchor.click();
      URL.revokeObjectURL(url);
      setMessage({ tone: "ok", text: `Backup saved: ${backup.products.length} products, ${backup.templates.length} templates, ${backup.assets.length} images.` });
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "Backup failed." });
    } finally {
      setBusy(null);
    }
  };

  const runRestore = async () => {
    if (!pendingFile) return;
    setBusy("restore");
    setMessage(null);
    try {
      const result = await restoreBackup(getStorage(), pendingFile.text);
      setReport(result);
      setPendingFile(null);
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "Restore failed." });
      setPendingFile(null);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void file.text().then((text) => {
            setReport(null);
            setMessage(null);
            setPendingFile({ name: file.name, text });
          });
        }}
      />

      <div>
        <h3 className="text-[13px] font-semibold text-[var(--color-ink)]">Where your data lives</h3>
        <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-ink-dim)]">
          Everything is stored in this browser on this computer{usage ? ` (about ${usage})` : ""}.
          Nothing is sent anywhere. Clearing the browser&apos;s site data, or using another browser or
          PC, starts from scratch, so keep a backup.
        </p>
        <p className="mt-1.5 text-[11px]">
          {persisted === null ? (
            <span className="text-[var(--color-ink-faint)]">Checking storage protection…</span>
          ) : persisted ? (
            <span className="text-[var(--color-success)]">● Protected: the browser won&apos;t clear this data to free space.</span>
          ) : (
            <span className="text-[var(--color-warning)]">
              ● Not protected: the browser may clear this data if the disk runs low.{" "}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => void requestPersistentStorage().then(setPersisted)}
              >
                Ask the browser to protect it
              </button>
            </span>
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="primary" disabled={busy !== null} onClick={() => void downloadBackup()}>
          {busy === "backup" ? "Preparing…" : "Download backup"}
        </Button>
        <Button disabled={busy !== null} onClick={() => fileRef.current?.click()}>
          Restore from backup…
        </Button>
      </div>
      <p className="text-[11px] leading-snug text-[var(--color-ink-faint)]">
        A backup is one file with the product catalogue, all templates and their version history,
        images, settings and print history.
      </p>

      {message ? (
        <p role="status" className={`text-[12px] ${message.tone === "ok" ? "text-[var(--color-success)]" : "text-[var(--color-danger)]"}`}>
          {message.text}
        </p>
      ) : null}

      {pendingFile ? (
        <div role="alertdialog" aria-label="Confirm restore" className="space-y-2 rounded-lg border border-[var(--color-warning)]/50 bg-[var(--color-warning)]/8 p-3">
          <p className="text-[12px] font-semibold text-[var(--color-ink)]">
            Replace everything with “{pendingFile.name}”?
          </p>
          <p className="text-[11px] leading-snug text-[var(--color-ink-dim)]">
            The current catalogue, templates, images, settings and history on this computer will be
            replaced by the backup. Download a backup of the current data first if you might want it back.
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="danger" disabled={busy !== null} onClick={() => void runRestore()}>
              {busy === "restore" ? "Restoring…" : "Replace and restore"}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => setPendingFile(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {report ? (
        <div role="status" className="space-y-2 rounded-lg border border-[#c9dfd4] bg-[#f0faf4] p-3">
          <p className="text-[12px] font-semibold text-[var(--color-ink)]">
            Restored {report.products} products, {report.templates} templates and {report.assets} images.
          </p>
          <IssueList issues={report.issues} />
          <p className="text-[11px] text-[var(--color-ink-dim)]">Reload to start using the restored data.</p>
          <Button size="sm" variant="primary" onClick={() => window.location.reload()}>Reload now</Button>
        </div>
      ) : null}
    </div>
  );
}
