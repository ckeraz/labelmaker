import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppStartup } from "./AppStartup";
import { bootstrapApp } from "@/state/bootstrap";

vi.mock("@/state/bootstrap", () => ({ bootstrapApp: vi.fn() }));
beforeEach(() => vi.mocked(bootstrapApp).mockReset());
afterEach(cleanup);

it("shows loading and withholds workspace controls until initialization finishes", async () => {
  let finish!: () => void;
  vi.mocked(bootstrapApp).mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
  render(<AppStartup><button>Print label</button></AppStartup>);
  expect(screen.getByText("Loading your workspace…")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Print label" })).toBeNull();
  await act(async () => finish());
  expect(screen.queryByText("Loading your workspace…")).toBeNull();
  expect(screen.getByRole("button", { name: "Print label" })).toBeTruthy();
});

it("offers a working retry after a load failure", async () => {
  vi.mocked(bootstrapApp).mockRejectedValueOnce(new Error("Storage unavailable"));
  render(<AppStartup><button>Print label</button></AppStartup>);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Print label" })).toBeNull();
  vi.mocked(bootstrapApp).mockResolvedValueOnce();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("button", { name: "Print label" })).toBeTruthy();
  expect(bootstrapApp).toHaveBeenCalledTimes(2);
});
