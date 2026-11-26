import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("./autosave", () => ({ startAutosave: vi.fn() }));
beforeEach(() => vi.resetModules());
afterEach(() => vi.restoreAllMocks());

it("shares pending startup and starts autosave only once across repeated mounts", async () => {
  const { MemoryStorageProvider } = await import("@/storage");
  const read = vi.spyOn(MemoryStorageProvider.prototype, "getProducts");
  const { bootstrapApp } = await import("./bootstrap");
  const { startAutosave } = await import("./autosave");
  vi.mocked(startAutosave).mockClear();
  const first = bootstrapApp();
  expect(bootstrapApp()).toBe(first);
  await first;
  await bootstrapApp();
  expect(read).toHaveBeenCalledTimes(1);
  expect(startAutosave).toHaveBeenCalledTimes(1);
  const { useEditor } = await import("./editorStore");
  expect(useEditor.getState().draft).not.toBeNull();
});

it("allows a fresh initialization attempt after a rejected read", async () => {
  const { MemoryStorageProvider } = await import("@/storage");
  const read = vi.spyOn(MemoryStorageProvider.prototype, "getProducts")
    .mockRejectedValueOnce(new Error("Read failed"));
  const { bootstrapApp } = await import("./bootstrap");
  await expect(bootstrapApp()).rejects.toThrow("Read failed");
  await expect(bootstrapApp()).resolves.toBeUndefined();
  expect(read).toHaveBeenCalledTimes(2);
});
