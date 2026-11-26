"use client";

import { useJob } from "@/state/jobStore";
import { addCurrentJobToQueue, usePrint } from "@/state/printStore";
import { productField } from "@/domain/product";
import type { Product } from "@/domain/product";
import { Button, IconButton } from "@/components/ui/controls";
import { Icon } from "@/components/ui/Icon";
import { NumberField } from "@/components/ui/fields";
import { useHistory } from "@/state/historyStore";
import { printCurrentLabel } from "./printAction";

const STANDARD_FIELDS = ["description", "option1", "option2", "option3"];
const FIELD_LABELS: Record<string, string> = {
  option1: "Option 1", option2: "Option 2", option3: "Option 3",
};

/** The product, packed quantity and physical copy count for this label. */
export function JobPanel() {
  const product = useJob((s) => s.product);
  const quantity = useJob((s) => s.quantity);
  const copies = useJob((s) => s.copies);
  const printing = usePrint((s) => s.status === "printing");
  const extras = Object.keys(product ?? {}).filter(
    (key) => key !== "sku" && !STANDARD_FIELDS.includes(key),
  );

  return (
    <div className="job-panel">
      {product ? (
        <div className="loaded-product">
          <div className="loaded-product-top">
            <div className="loaded-product-icon"><Icon name="products" width={19} height={19} /></div>
            <div className="min-w-0 flex-1">
              <div className="eyebrow">Selected product</div>
              <div className="loaded-product-sku" title={product.sku}>{product.sku}</div>
            </div>
            <Button
              size="sm"
              variant="ghost"
              title="Clear this product and scan another (Esc)"
              onClick={() => {
                useJob.getState().newLabel();
                document.getElementById("sku-input")?.focus();
              }}
            >
              Clear
            </Button>
          </div>
          <p className="loaded-product-description">{productField(product, "description") || "No description"}</p>
          <details className="product-details">
            <summary>View or edit label fields <span>⌄</span></summary>
            <p>Edits here apply to this label only.</p>
            <div className="product-field-list">
              {STANDARD_FIELDS.filter((field) => field === "description" || productField(product, field)).map((field) => (
                <ProductFieldRow key={field} product={product} field={field} />
              ))}
              {extras.map((field) => <ProductFieldRow key={field} product={product} field={field} />)}
            </div>
          </details>
        </div>
      ) : (
        <div className="job-empty">
          <span className="job-empty-icon"><Icon name="scan" width={21} height={21} /></span>
          <div><strong>No product selected</strong><p>Scan or type a SKU in the box at the top, or pick one from Products on the left.</p></div>
        </div>
      )}

      <div className="job-step">
        <div className="job-step-title"><div><h3>Packed quantity</h3><p>Units inside this package · optional</p></div></div>
        <div className="quantity-control">
          <IconButton label="Decrease packed quantity" onClick={() => useJob.getState().incrementQuantity(-1)}>−</IconButton>
          <input
            id="qty-input"
            aria-label="Packed quantity (on label)"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            value={quantity ?? ""}
            placeholder="Leave blank to omit"
            onChange={(e) => {
              const raw = e.target.value;
              useJob.getState().setQuantity(raw === "" ? undefined : Number(raw));
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && product) {
                e.preventDefault();
                void printCurrentLabel();
              }
            }}
          />
          <IconButton label="Increase packed quantity" onClick={() => useJob.getState().incrementQuantity(1)}>+</IconButton>
          {quantity !== undefined ? <IconButton label="Clear packed quantity" onClick={() => useJob.getState().setQuantity(undefined)}>×</IconButton> : null}
        </div>
      </div>

      <div className="job-step job-output">
        <div className="job-step-title"><div><h3>Print labels</h3><p>Choose how many identical labels</p></div></div>
        <div className="job-output-row">
          <NumberField label="Copies" min={1} step={1} value={copies} onValueChange={(v) => useJob.getState().setCopies(v ?? 1)} />
          <Button disabled={!product} onClick={() => addCurrentJobToQueue()} title="Add this label to the print queue">Add to queue</Button>
        </div>
        <Button variant="primary" disabled={!product || printing} className="job-print-button" icon={<Icon name="print" width={17} height={17} />} onClick={() => void printCurrentLabel()}>
          Print {copies > 1 ? `${copies} labels` : "label"}<Icon name="arrow" width={17} height={17} />
        </Button>
      </div>
    </div>
  );
}

const RECENT_COUNT = 5;

/** Pack mode's right column: the job controls plus quick reprints. */
export function PackPanel() {
  return (
    <>
      <JobPanel />
      <RecentPrints />
    </>
  );
}

function RecentPrints() {
  const entries = useHistory((s) => s.entries);
  const printing = usePrint((s) => s.status === "printing");
  const recent = entries.slice(0, RECENT_COUNT);
  if (recent.length === 0) return null;
  return (
    <section className="recent-prints" aria-label="Recently printed">
      <div className="recent-prints-heading">
        <h3>Recently printed</h3>
        <button
          type="button"
          onClick={() =>
            document.getElementById("left-sidebar")?.dispatchEvent(
              new CustomEvent("labelmaker:open-tab", { detail: "history", bubbles: true }),
            )
          }
        >
          All history
        </button>
      </div>
      <ul>
        {recent.map((entry) => (
          <li key={entry.id}>
            <span className="min-w-0 flex-1">
              <span className="recent-sku">{entry.job.productSku}</span>
              <span className="recent-meta">
                {entry.job.runtimeData.quantity !== undefined ? `QTY ${entry.job.runtimeData.quantity} · ` : ""}
                × {entry.job.copies} · {new Date(entry.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </span>
            <Button
              size="sm"
              variant="ghost"
              disabled={printing}
              title={`Print ${entry.job.productSku} again, exactly as before`}
              onClick={() => void usePrint.getState().reprint(entry)}
            >
              Reprint
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProductFieldRow({ product, field }: { product: Product; field: string }) {
  const override = useJob((s) => s.overrides[field]);
  const catalogueValue = productField(product, field);
  const shown = override ?? catalogueValue ?? "";
  return (
    <div className="product-field-row">
      <span>{FIELD_LABELS[field] ?? field}</span>
      <input
        aria-label={`${FIELD_LABELS[field] ?? field} for this label`}
        value={shown}
        placeholder="—"
        onChange={(e) => useJob.getState().setOverride(field, e.target.value)}
        className={override !== undefined ? "is-overridden" : ""}
      />
      {override !== undefined ? (
        <button type="button" title={`Restore catalogue value: ${catalogueValue ?? "—"}`} onClick={() => useJob.getState().setOverride(field, undefined)}>Revert</button>
      ) : null}
    </div>
  );
}
