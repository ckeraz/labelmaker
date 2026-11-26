import { create } from "zustand";
import {
  emptyRuntimeData,
  makeLabelJob,
  type LabelJob,
  type LabelRuntimeData,
  type Product,
} from "@/domain/product";
import { createBindingContext, type BindingContext } from "@/domain/binding";
import type { ProductSource } from "@/catalogue";
import { useSettings } from "./settingsStore";
import { useTemplateStore } from "./templateStore";

/**
 * State of the label being prepared right now.
 *
 * `product` is catalogue master data (read-only here); `quantity`/`overrides`
 * are transactional label data for this job only. `copies` is how many
 * identical physical labels to print — never derived from `quantity`.
 */
interface JobState {
  product: Product | null;
  quantity: number | undefined;
  overrides: Record<string, string>;
  copies: number;
  templateId: string | null;
  /** Resolved SKU lookup error for the last load attempt. */
  loadError: string | null;

  loadSku(sku: string, source: ProductSource): Promise<boolean>;
  loadProduct(product: Product): void;
  setQuantity(quantity: number | undefined): void;
  incrementQuantity(delta: number): void;
  setCopies(copies: number): void;
  setOverride(field: string, value: string | undefined): void;
  clearOverrides(): void;
  setTemplate(templateId: string): void;
  /** Clear the current job and return to SKU entry. Never touches catalogue. */
  newLabel(): void;
  /** Apply post-print behaviour configured in settings. */
  afterPrint(): void;
  runtimeData(): LabelRuntimeData;
  bindingContext(): BindingContext;
  buildJob(): LabelJob | null;
}

export const useJob = create<JobState>((set, get) => ({
  product: null,
  quantity: undefined,
  overrides: {},
  copies: 1,
  templateId: null,
  loadError: null,

  async loadSku(sku, source) {
    const trimmed = sku.trim();
    if (!trimmed) {
      set({ loadError: "Enter or scan an SKU" });
      return false;
    }
    const product = await source.findBySku(trimmed);
    if (!product) {
      set({ loadError: `No product found for SKU “${trimmed}”` });
      return false;
    }
    get().loadProduct(product);
    return true;
  },

  loadProduct(product) {
    const { rememberQuantity } = useSettings.getState().settings;
    const keepQuantity = rememberQuantity ? get().quantity : undefined;
    set({
      product,
      quantity: keepQuantity,
      overrides: {},
      loadError: null,
    });
  },

  setQuantity(quantity) {
    const clean =
      quantity === undefined || !Number.isFinite(quantity) ? undefined : Math.max(0, Math.trunc(quantity));
    set({ quantity: clean });
  },

  incrementQuantity(delta) {
    const current = get().quantity ?? 0;
    get().setQuantity(current + delta);
  },

  setCopies(copies) {
    set({ copies: Math.max(1, Math.trunc(copies) || 1) });
  },

  setOverride(field, value) {
    if (field === "sku" || field === "quantity") return; // reserved: never overridable
    const overrides = { ...get().overrides };
    if (value === undefined || value.trim() === "") delete overrides[field];
    else overrides[field] = value;
    set({ overrides });
  },

  clearOverrides() {
    set({ overrides: {} });
  },

  setTemplate(templateId) {
    set({ templateId });
  },

  newLabel() {
    const keepCopies = get().copies;
    set({
      product: null,
      quantity: undefined,
      overrides: {},
      copies: keepCopies,
      templateId: get().templateId,
      loadError: null,
    });
  },

  afterPrint() {
    const behaviour = useSettings.getState().settings.afterPrint;
    if (behaviour === "clear-and-focus-sku") {
      get().newLabel();
    } else if (behaviour === "keep-product") {
      set({ quantity: undefined, overrides: {} });
    }
    // "keep-product-and-quantity": leave the job untouched.
  },

  runtimeData() {
    return makeRuntime(get());
  },

  bindingContext() {
    const state = get();
    return createBindingContext(
      state.product ?? { sku: "" },
      makeRuntime(state),
    );
  },

  buildJob() {
    const state = get();
    const templateId = state.templateId ?? useTemplateStore.getState().activeId;
    if (!state.product || !templateId) return null;
    return makeLabelJob({
      product: state.product,
      runtimeData: makeRuntime(state),
      templateId,
      copies: state.copies,
    });
  },
}));

function makeRuntime(state: {
  quantity: number | undefined;
  overrides: Record<string, string>;
}): LabelRuntimeData {
  const data = emptyRuntimeData();
  if (state.quantity !== undefined) data.quantity = state.quantity;
  data.overrides = { ...state.overrides };
  return data;
}
