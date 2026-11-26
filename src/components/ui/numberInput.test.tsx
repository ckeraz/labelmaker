import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { JobPanel } from "@/components/app/JobPanel";
import { QueueView } from "@/components/panels/QueuePanel";
import { useJob } from "@/state/jobStore";
import { useQueue } from "@/state/queueStore";
import { useState } from "react";
import { CompactNumberField } from "./fields";

beforeEach(() => {
  useJob.getState().newLabel();
  useQueue.getState().clear();
});
afterEach(cleanup);

it("pack-mode Copies can be cleared and retyped (1 → 20)", () => {
  render(<JobPanel />);
  const input = screen.getByLabelText("Copies") as HTMLInputElement;
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "" } });
  expect(input.value).toBe("");
  fireEvent.change(input, { target: { value: "20" } });
  expect(input.value).toBe("20");
  expect(useJob.getState().copies).toBe(20);
});

it("queue Copies can be cleared and retyped, and falls back to 1 when left empty", () => {
  useQueue.getState().addRow({ sku: "A", product: { sku: "A" }, copies: 1, templateId: "t1" });
  render(<QueueView />);
  const input = screen.getByLabelText("Copies for A") as HTMLInputElement;
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "" } });
  expect(input.value).toBe("");
  fireEvent.change(input, { target: { value: "20" } });
  expect(useQueue.getState().rows[0]!.copies).toBe(20);

  fireEvent.change(input, { target: { value: "" } });
  fireEvent.blur(input);
  expect(input.value).toBe("1");
  expect(useQueue.getState().rows[0]!.copies).toBe(1);
});

it("compact inspector fields (X/Y/W/H) can be cleared and retyped, restoring on blur if left empty", () => {
  const committed: number[] = [];
  function Harness() {
    const [x, setX] = useState(5);
    return <CompactNumberField label="X" title="X position (mm)" value={x} onValueChange={(v) => { committed.push(v); setX(v); }} />;
  }
  render(<Harness />);
  const input = screen.getByLabelText("X position (mm)") as HTMLInputElement;
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "" } });
  expect(input.value).toBe("");
  expect(committed).toEqual([]); // empty never moves the element
  fireEvent.change(input, { target: { value: "12.5" } });
  expect(committed).toEqual([12.5]);

  fireEvent.change(input, { target: { value: "" } });
  fireEvent.blur(input);
  expect(input.value).toBe("12.5");
});
