import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DEMO_TEMPLATES } from "@/data/demo-templates";
import { cloneTemplate } from "@/domain/template";
import { LabelCanvas } from "./LabelCanvas";
import { JobPanel } from "@/components/app/JobPanel";
import { useEditor } from "@/state/editorStore";
import { useJob } from "@/state/jobStore";
import { usePrint } from "@/state/printStore";
import { renderJobSvg } from "@/render";

const standard = DEMO_TEMPLATES.find((template) => template.id === "tpl-standard-62x50")!;

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  useJob.getState().newLabel();
  useJob.getState().setTemplate(standard.id);
  useEditor.getState().open(cloneTemplate(standard));
  usePrint.getState().setPreviewOpen(false);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("exposes quantity before a product is loaded and keeps print copies independent", () => {
  render(<JobPanel />);
  const quantity = screen.getByRole("spinbutton", { name: "Packed quantity (on label)" });
  fireEvent.change(quantity, { target: { value: "24" } });
  expect(useJob.getState().quantity).toBe(24);
  expect(useJob.getState().copies).toBe(1);
  expect((screen.getByRole("button", { name: "Print label" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Increase packed quantity" }));
  expect(useJob.getState().quantity).toBe(25);
  fireEvent.click(screen.getByRole("button", { name: "Clear packed quantity" }));
  expect(useJob.getState().quantity).toBeUndefined();
});

it("double-click edits the runtime quantity, updates the sidebar and print, and preserves the binding", () => {
  useJob.getState().loadProduct({ sku: "TEST-1" });
  const { container } = render(<><LabelCanvas /><JobPanel /></>);
  const original = useEditor.getState().draft;
  fireEvent.doubleClick(container.querySelector('[data-el="quantity"]')!);
  const input = screen.getByRole("spinbutton", { name: "Packed quantity" });
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: "24" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.queryByRole("spinbutton", { name: "Packed quantity" })).toBeNull();
  expect((screen.getByRole("spinbutton", { name: "Packed quantity (on label)" }) as HTMLInputElement).value).toBe("24");
  expect(useEditor.getState().draft).toBe(original);
  expect(usePrint.getState().previewOpen).toBe(false);
  expect(renderJobSvg(useJob.getState().buildJob()!, standard)).toContain("QTY: 24");
  expect(useJob.getState().product).toEqual({ sku: "TEST-1" });
});

it("cancels with Escape and commits blank on blur to omit quantity from printing", () => {
  useJob.getState().loadProduct({ sku: "TEST-1" });
  useJob.getState().setQuantity(7);
  const { container } = render(<LabelCanvas />);
  const hit = container.querySelector('[data-el="quantity"]')!;
  fireEvent.doubleClick(hit);
  let input = screen.getByRole("spinbutton", { name: "Packed quantity" });
  fireEvent.change(input, { target: { value: "99" } });
  fireEvent.keyDown(input, { key: "Escape" });
  expect(useJob.getState().quantity).toBe(7);
  expect(useEditor.getState().selection).toEqual(["quantity"]);
  fireEvent.doubleClick(hit);
  input = screen.getByRole("spinbutton", { name: "Packed quantity" });
  fireEvent.change(input, { target: { value: "" } });
  fireEvent.blur(input);
  expect(useJob.getState().quantity).toBeUndefined();
  expect(renderJobSvg(useJob.getState().buildJob()!, standard)).not.toContain("QTY:");
});

it("does not open quantity editing for unrelated text and closes when templates change", () => {
  const { container } = render(<LabelCanvas />);
  fireEvent.doubleClick(container.querySelector('[data-el="sku"]')!);
  expect(screen.queryByRole("spinbutton", { name: "Packed quantity" })).toBeNull();
  fireEvent.doubleClick(container.querySelector('[data-el="quantity"]')!);
  expect(screen.getByRole("spinbutton", { name: "Packed quantity" })).toBeTruthy();
  act(() => useEditor.getState().open(cloneTemplate(standard)));
  expect(screen.queryByRole("spinbutton", { name: "Packed quantity" })).toBeNull();
});

it("handles double-clicks retargeted by drag capture without treating empty canvas as quantity", () => {
  const { container } = render(<LabelCanvas />);
  const hit = container.querySelector('[data-el="quantity"]')!;
  const svg = hit.closest("svg")!;
  svg.setPointerCapture = vi.fn();
  svg.releasePointerCapture = vi.fn();
  fireEvent.pointerDown(hit);
  fireEvent.pointerUp(svg);
  fireEvent.doubleClick(svg);
  expect(screen.getByRole("spinbutton", { name: "Packed quantity" })).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("spinbutton", { name: "Packed quantity" }), { key: "Escape" });
  fireEvent.pointerDown(svg);
  fireEvent.pointerUp(svg);
  fireEvent.doubleClick(svg);
  expect(screen.queryByRole("spinbutton", { name: "Packed quantity" })).toBeNull();
});

it("double-click edits ordinary text in place, keeping bindings as typed", () => {
  const { container } = render(<LabelCanvas />);
  const target = useEditor.getState().draft!.elements.find(
    (el) => el.type === "text" && !/quantity/.test(el.content) && !el.locked,
  )!;
  fireEvent.doubleClick(container.querySelector(`[data-el="${target.id}"]`)!);
  const box = screen.getByRole("textbox");
  expect(document.activeElement).toBe(box);
  fireEvent.change(box, { target: { value: "Made in AU · {{sku}}" } });
  fireEvent.keyDown(box, { key: "Enter" });
  expect(screen.queryByRole("textbox")).toBeNull();
  const updated = useEditor.getState().draft!.elements.find((el) => el.id === target.id);
  expect(updated?.type === "text" && updated.content).toBe("Made in AU · {{sku}}");
  // One undo step restores the original text.
  useEditor.getState().undo();
  const reverted = useEditor.getState().draft!.elements.find((el) => el.id === target.id);
  expect(reverted?.type === "text" && reverted.content).toBe(target.type === "text" ? target.content : "");
});

it("Escape cancels an in-place text edit", () => {
  const { container } = render(<LabelCanvas />);
  const target = useEditor.getState().draft!.elements.find(
    (el) => el.type === "text" && !/quantity/.test(el.content) && !el.locked,
  )!;
  fireEvent.doubleClick(container.querySelector(`[data-el="${target.id}"]`)!);
  const box = screen.getByRole("textbox");
  fireEvent.change(box, { target: { value: "should not stick" } });
  fireEvent.keyDown(box, { key: "Escape" });
  const after = useEditor.getState().draft!.elements.find((el) => el.id === target.id);
  expect(after?.type === "text" && after.content).toBe(target.type === "text" ? target.content : "");
});
