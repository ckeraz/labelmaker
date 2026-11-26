import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { Modal } from "./overlay";

afterEach(cleanup);

/** Like the real dialogs: a controlled field and a new onClose every render. */
function NameDialog({ onClose }: { onClose(): void }) {
  const [name, setName] = useState("Untitled");
  return (
    <Modal open title="New template" onClose={() => onClose()}>
      <input aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} />
    </Modal>
  );
}

it("focuses the first field on open and keeps focus there while typing", () => {
  render(<NameDialog onClose={() => {}} />);
  const field = screen.getByRole("textbox", { name: "Name" });
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: "Shelf label" } });
  fireEvent.change(field, { target: { value: "Shelf label 2" } });
  expect(document.activeElement).toBe(field);
});

it("focuses the close button when there are no fields, and Escape closes", () => {
  const onClose = vi.fn();
  render(<Modal open title="Clear queue" onClose={onClose}><p>Sure?</p></Modal>);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close dialog" }));
  fireEvent.keyDown(document, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
});
