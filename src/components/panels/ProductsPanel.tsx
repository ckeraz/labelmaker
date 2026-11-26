"use client";

import { useEffect, useRef, useState } from "react";
import { joinOptions, type Product } from "@/domain/product";
import { useCatalogue } from "@/state/catalogueStore";
import { useJob } from "@/state/jobStore";
import { useSettings } from "@/state/settingsStore";
import { focusAfterProductLoad } from "@/components/app/focusJob";
import { Button, Toggle } from "@/components/ui/controls";
import { decodeCatalogueBytes } from "@/catalogue";
import { EmptyState, Section, TextAreaView, TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/overlay";
import { IssueList, downloadText } from "./shared";

const PAGE_SIZE = 50;

function ProductRow({
  product,
  onPick,
}: {
  product: Product;
  onPick(product: Product): void;
}) {
  const options = joinOptions([product.option1, product.option2, product.option3]);
  return (
    <button
      type="button"
      onClick={() => onPick(product)}
      className="product-row"
    >
      <span className="flex min-w-0 items-baseline justify-between gap-2">
        <span className="shrink-0 font-mono text-[12px] font-semibold text-[var(--color-ink)]">
          {product.sku}
        </span>
        {options ? (
          <span className="min-w-0 truncate text-[11px] text-[var(--color-ink-faint)]" title={options}>
            {options}
          </span>
        ) : null}
      </span>
      {product.description ? (
        <span className="truncate text-[11px] text-[var(--color-ink-dim)]" title={product.description}>
          {product.description}
        </span>
      ) : null}
    </button>
  );
}

export function ProductsPanel() {
  const products = useCatalogue((s) => s.products);
  const recents = useCatalogue((s) => s.recents);
  const lastImport = useCatalogue((s) => s.lastImport);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [dismissedAt, setDismissedAt] = useState(0);
  const [replaceOnImport, setReplaceOnImport] = useState(false);
  const [importing, setImporting] = useState(false);
  const searchSeq = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    const seq = ++searchSeq.current;
    const timer = window.setTimeout(
      () => {
        if (searchSeq.current !== seq) return;
        setShown(PAGE_SIZE);
        if (trimmed === "") {
          setResults(null);
          setSearching(false);
          setSearchError(null);
          return;
        }
        setSearching(true);
        useCatalogue
          .getState()
          .search(trimmed)
          .then((found) => {
            if (searchSeq.current !== seq) return;
            setResults(found);
            setSearching(false);
            setSearchError(null);
          })
          .catch(() => {
            if (searchSeq.current !== seq) return;
            setResults([]);
            setSearching(false);
            setSearchError("Search failed — the product source did not respond.");
          });
      },
      trimmed === "" ? 0 : 150,
    );
    return () => window.clearTimeout(timer);
  }, [query]);

  const pickProduct = (product: Product) => {
    useJob.getState().loadProduct(product);
    useCatalogue.getState().addRecent(product.sku);
    focusAfterProductLoad(useSettings.getState().settings.focusQuantityAfterLoad);
  };

  const importFiles = async (files: ReadonlyArray<File>) => {
    setImporting(true);
    try {
      for (const [i, file] of files.entries()) {
        // Bytes, not file.text(): exports are often Windows-1252 or mixed encoding.
        const text = decodeCatalogueBytes(await file.arrayBuffer());
        // .csv → csv; anything else is treated as JSON.
        const format = file.name.toLowerCase().endsWith(".csv") ? "csv" : "json";
        // With several files, only the first replaces; the rest merge into it.
        useCatalogue.getState().importText(text, format, { replace: replaceOnImport && i === 0 });
      }
    } finally {
      setImporting(false);
    }
  };

  const exportCatalogueFile = (format: "json" | "csv") => {
    downloadText(
      `catalogue.${format}`,
      useCatalogue.getState().exportText(format),
      format === "csv" ? "text/csv" : "application/json",
    );
  };

  const recentProducts = recents
    .map((sku) => products.find((p) => p.sku === sku))
    .filter((p): p is Product => p !== undefined);
  const trimmedQuery = query.trim();
  const searchingActive = trimmedQuery !== "";
  const list: Product[] = searchingActive ? results ?? [] : products;
  const reportVisible = lastImport !== null && lastImport.at > dismissedAt;

  return (
    <div
      className="relative min-h-full"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void importFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <input
        ref={fileInputRef}
        id="catalogue-import-input"
        type="file"
        accept=".json,.csv,application/json,text/csv"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length > 0) void importFiles(Array.from(files));
          e.target.value = "";
        }}
      />

      <div className="product-search">
        <TextField
          label="Filter products"
          type="search"
          placeholder="Filter this list by SKU or description…"
          aria-label="Filter product list"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <details className="catalogue-tools">
        <summary>Import & export catalogue <span>⌄</span></summary>
      <Section title="Catalogue files">
        <div className="grid grid-cols-2 gap-1.5">
          <Button size="sm" disabled={importing} onClick={() => fileInputRef.current?.click()}>
            {importing ? "Importing…" : "Import…"}
          </Button>
          <Button size="sm" onClick={() => setPasteOpen(true)}>
            Paste JSON…
          </Button>
          <Button size="sm" variant="ghost" onClick={() => exportCatalogueFile("json")}>
            Export JSON
          </Button>
          <Button size="sm" variant="ghost" onClick={() => exportCatalogueFile("csv")}>
            Export CSV
          </Button>
        </div>
        <label className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-ink-dim)]">
          <span>Replace existing catalogue</span>
          <Toggle
            checked={replaceOnImport}
            onChange={setReplaceOnImport}
            label="Replace existing catalogue on import"
          />
        </label>
        <p className="text-[11px] text-[var(--color-ink-faint)]">
          {replaceOnImport
            ? "The imported file becomes the whole catalogue."
            : "Imported products are added; matching SKUs are updated."}{" "}
          Drop a .json or .csv file anywhere on this panel to import it. CSV needs a
          SKU or Code column; Product Name, Description and Option 1–3 are recognised.
        </p>
      </Section>
      </details>

      {reportVisible && lastImport ? (
        <div role="status" className="m-3 space-y-1.5 rounded-lg border border-[#c9dfd4] bg-[#f0faf4] px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--color-ink)]">
              Imported {lastImport.accepted.toLocaleString()} product{lastImport.accepted === 1 ? "" : "s"}
              {lastImport.replaced ? " (catalogue replaced)" : ""}
            </span>
            <Button size="sm" variant="ghost" onClick={() => setDismissedAt(lastImport.at)}>Dismiss</Button>
          </div>
          {lastImport.duplicates.length > 0 ? (
            <p className="max-h-20 overflow-y-auto break-words text-[11px] text-[var(--color-ink-dim)]">
              Duplicate SKUs skipped: {lastImport.duplicates.join(", ")}
            </p>
          ) : null}
          <IssueList issues={lastImport.issues} />
        </div>
      ) : null}

      {products.length === 0 ? (
        <EmptyState
          title="No products in the catalogue"
          description="Import a JSON or CSV catalogue to start designing labels."
          action={
            <Button size="sm" variant="primary" onClick={() => fileInputRef.current?.click()}>
              Import catalogue
            </Button>
          }
        />
      ) : searchingActive ? (
        <Section title={`Results for “${trimmedQuery}”`}>
          {searching ? (
            <p className="px-1 text-[11px] text-[var(--color-ink-faint)]">Searching…</p>
          ) : searchError ? (
            <p className="px-1 text-[11px] text-[var(--color-danger)]">{searchError}</p>
          ) : list.length === 0 ? (
            <EmptyState
              title="No matching products"
              description="Try a different SKU fragment or description word."
            />
          ) : (
            <>
              {list.slice(0, shown).map((product) => (
                <ProductRow key={product.sku} product={product} onPick={pickProduct} />
              ))}
              {list.length > shown ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="w-full"
                  onClick={() => setShown((s) => s + PAGE_SIZE)}
                >
                  Show more ({(list.length - shown).toLocaleString()} remaining)
                </Button>
              ) : null}
              <p className="px-1 text-[11px] text-[var(--color-ink-faint)]">
                Showing {Math.min(shown, list.length).toLocaleString()} of{" "}
                {list.length.toLocaleString()}
              </p>
            </>
          )}
        </Section>
      ) : (
        <>
          {recentProducts.length > 0 ? (
            <Section title="Recently used">
              {recentProducts.slice(0, 5).map((product) => (
                <ProductRow key={product.sku} product={product} onPick={pickProduct} />
              ))}
            </Section>
          ) : null}
          <Section title="All products">
            {products.slice(0, shown).map((product) => (
              <ProductRow key={product.sku} product={product} onPick={pickProduct} />
            ))}
            {products.length > shown ? (
              <Button
                size="sm"
                variant="ghost"
                className="w-full"
                onClick={() => setShown((s) => s + PAGE_SIZE)}
              >
                Show more ({(products.length - shown).toLocaleString()} remaining)
              </Button>
            ) : null}
            <p className="px-1 text-[11px] text-[var(--color-ink-faint)]">
              Showing {Math.min(shown, products.length).toLocaleString()} of{" "}
              {products.length.toLocaleString()}
            </p>
          </Section>
        </>
      )}

      {dragging ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-md border-2 border-dashed border-[var(--color-accent)] bg-[var(--color-panel)]/85">
          <p className="text-[12px] font-semibold text-[var(--color-accent-strong)]">
            Drop .json or .csv to import
          </p>
        </div>
      ) : null}

      <Modal
        open={pasteOpen}
        title="Paste catalogue JSON"
        width="420px"
        onClose={() => setPasteOpen(false)}
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setPasteOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={pasteText.trim() === ""}
              onClick={() => {
                useCatalogue.getState().importText(pasteText, "json");
                setPasteText("");
                setPasteOpen(false);
              }}
            >
              Import
            </Button>
          </>
        }
      >
        <TextAreaView
          label="Catalogue JSON"
          value={pasteText}
          onChange={setPasteText}
          rows={10}
          mono
          placeholder={'[\n  { "sku": "SKU-1001", "description": "Cotton t-shirt", "option1": "Black" }\n]'}
        />
      </Modal>
    </div>
  );
}
