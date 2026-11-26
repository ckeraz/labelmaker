"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { joinOptions, type Product } from "@/domain/product";
import { normaliseScan } from "@/domain/settings";
import { useCatalogue } from "@/state/catalogueStore";
import { useJob } from "@/state/jobStore";
import { useEditor } from "@/state/editorStore";
import { useTemplateStore } from "@/state/templateStore";
import { usePrint } from "@/state/printStore";
import { useSettings } from "@/state/settingsStore";
import { useUi } from "@/state/uiStore";
import { Button, IconButton, Spinner } from "@/components/ui/controls";
import { Icon } from "@/components/ui/Icon";
import { playCue } from "@/components/ui/sound";
import type { WorkspaceMode } from "@/domain/settings";
import { printCurrentLabel } from "./printAction";
import { focusAfterProductLoad } from "./focusJob";

const SUGGESTION_LIMIT = 6;
const SUGGESTION_MIN_CHARS = 2;
const SUGGESTION_DELAY_MS = 120;

const MODES: ReadonlyArray<{ id: WorkspaceMode; label: string; hint: string }> = [
  { id: "pack", label: "Pack", hint: "Scan, set quantity and print" },
  { id: "design", label: "Design", hint: "Edit the label template" },
];

/**
 * One header row: brand, scan box (always visible in both modes), working
 * template, Pack/Design switch, history (Design only) and output actions.
 */
export function TopBar() {
  const mode = useSettings((s) => s.settings.workspaceMode);
  const templates = useTemplateStore((s) => s.templates);
  const activeId = useTemplateStore((s) => s.activeId);
  const product = useJob((s) => s.product);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const printing = usePrint((s) => s.status === "printing");

  return (
    <header className="app-header">
      <div className="app-brand">
        <span className="app-brand-name">Labelmaker</span>
      </div>

      <ScanBox />

      <div className="header-template">
        <label htmlFor="template-select" className="eyebrow">Template</label>
        <select
          id="template-select"
          value={activeId ?? ""}
          onChange={(e) => useTemplateStore.getState().setActive(e.target.value)}
          className="header-template-select"
        >
          {templates.map((t) => (
            <option key={t.id} value={t.id}>{t.name} · {t.widthMm} × {t.heightMm} mm</option>
          ))}
        </select>
      </div>

      <div className="mode-switch" role="radiogroup" aria-label="Workspace mode">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={mode === m.id}
            title={m.hint}
            className={mode === m.id ? "is-active" : ""}
            onClick={() => {
              useSettings.getState().update({ workspaceMode: m.id });
              useUi.getState().setCenterView("label");
            }}
          >
            <Icon name={m.id} width={16} height={16} />
            {m.label}
          </button>
        ))}
      </div>

      <div className="header-actions">
        {mode === "design" ? <div className="header-history" aria-label="Edit history">
          <IconButton inverse label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => useEditor.getState().undo()}>
            <Icon name="undo" width={17} height={17} />
          </IconButton>
          <IconButton inverse label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => useEditor.getState().redo()}>
            <Icon name="redo" width={17} height={17} />
          </IconButton>
        </div> : null}
        <Button
          variant="inverse"
          title="Preview (Ctrl+Shift+P)"
          icon={<Icon name="preview" width={16} height={16} />}
          onClick={() => usePrint.getState().setPreviewOpen(true)}
          disabled={!product}
        >
          Preview
        </Button>
        <Button
          variant={mode === "design" ? "primary" : "inverse"}
          title="Print label (Ctrl+P)"
          className="disabled:!border-white/10 disabled:!bg-white/8 disabled:!text-white/40 disabled:!opacity-100"
          icon={printing ? <Spinner /> : <Icon name="print" width={16} height={16} />}
          disabled={!product || printing}
          onClick={() => void printCurrentLabel()}
        >
          Print
        </Button>
        <IconButton inverse label="Settings" onClick={() => useUi.getState().setSettingsOpen(true)}>
          <Icon name="settings" width={18} height={18} />
        </IconButton>
      </div>
    </header>
  );
}

/**
 * SKU entry with product suggestions. Enter loads the typed SKU exactly
 * (barcode scanners type then press Enter) unless the user has arrowed onto a
 * suggestion, in which case that product is loaded.
 */
function ScanBox() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const loadError = useJob((s) => s.loadError);
  const product = useJob((s) => s.product);
  const searchSeq = useRef(0);

  useEffect(() => {
    const trimmed = query.trim();
    const seq = ++searchSeq.current;
    // Short queries show nothing (see `visible` below); no search needed.
    if (trimmed.length < SUGGESTION_MIN_CHARS) return;
    const timer = window.setTimeout(() => {
      useCatalogue
        .getState()
        .search(trimmed, SUGGESTION_LIMIT)
        .then((found) => {
          if (searchSeq.current !== seq) return;
          setSuggestions(found.slice(0, SUGGESTION_LIMIT));
          setActive(-1);
        })
        .catch(() => {
          if (searchSeq.current === seq) setSuggestions([]);
        });
    }, SUGGESTION_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Results for an older, longer query are hidden once the query gets short.
  const visible = query.trim().length >= SUGGESTION_MIN_CHARS ? suggestions : [];

  const reset = () => {
    searchSeq.current++;
    setQuery("");
    setSuggestions([]);
    setActive(-1);
    setOpen(false);
  };

  const pick = (picked: Product) => {
    playCue("scan-ok");
    useJob.getState().loadProduct(picked);
    useCatalogue.getState().addRecent(picked.sku);
    reset();
    focusAfterProductLoad(useSettings.getState().settings.focusQuantityAfterLoad);
  };

  const load = async () => {
    const chosen = open && active >= 0 ? visible[active] : undefined;
    if (chosen) {
      pick(chosen);
      return;
    }
    const sku = normaliseScan(query, useSettings.getState().settings);
    if (!sku || loading) return;
    setLoading(true);
    setOpen(false);
    const ok = await useJob.getState().loadSku(sku, useCatalogue.getState().source);
    setLoading(false);
    if (ok) {
      playCue("scan-ok");
      useCatalogue.getState().addRecent(useJob.getState().product!.sku);
      reset();
      focusAfterProductLoad(useSettings.getState().settings.focusQuantityAfterLoad);
    } else {
      playCue("scan-error");
      // Select the failed code so the next scan replaces it.
      (document.getElementById("sku-input") as HTMLInputElement | null)?.select();
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void load();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Some scanners end a scan with Tab rather than Enter.
    if (
      e.key === "Tab" && !e.shiftKey && query.trim() !== "" &&
      useSettings.getState().settings.scannerTabSubmits
    ) {
      e.preventDefault();
      void load();
      return;
    }
    if (e.key === "ArrowDown" && visible.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % visible.length);
    } else if (e.key === "ArrowUp" && visible.length > 0) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i <= 0 ? visible.length - 1 : i - 1));
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  };

  const showList = open && !loading && visible.length > 0;

  return (
    <form onSubmit={submit} className="scan-form" role="search">
      <Icon name="scan" className="scan-form-icon" width={20} height={20} />
      <input
        id="sku-input"
        autoFocus
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        placeholder={product ? "Scan the next SKU…" : "Scan or type a SKU or name…"}
        aria-label="Scan or enter product SKU"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls="sku-suggestions"
        aria-activedescendant={showList && active >= 0 ? `sku-suggestion-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
      />
      <button type="submit" disabled={loading || !query.trim()} className="scan-submit">
        {loading ? <Spinner /> : "Load"}<Icon name="arrow" width={16} height={16} />
      </button>
      {showList ? (
        <ul id="sku-suggestions" role="listbox" aria-label="Matching products" className="scan-suggestions">
          {visible.map((s, i) => {
            const options = joinOptions([s.option1, s.option2, s.option3]);
            return (
              <li
                key={s.sku}
                id={`sku-suggestion-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? "is-active" : ""}
                // mousedown, not click: keep focus in the input so blur doesn't close the list first
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(s);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="scan-suggestion-sku">{s.sku}</span>
                <span className="scan-suggestion-desc">{s.description || options || "—"}</span>
              </li>
            );
          })}
          <li role="presentation" className="scan-suggestions-hint">
            {active >= 0 ? "Enter loads the highlighted product" : "↑↓ to choose · Enter loads the typed SKU"}
          </li>
        </ul>
      ) : null}
      {loadError && !showList ? <div role="alert" className="scan-error">{loadError}</div> : null}
    </form>
  );
}
