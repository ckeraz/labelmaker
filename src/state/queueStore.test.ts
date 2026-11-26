import { beforeEach, describe, expect, it } from "vitest";
import { useQueue } from "./queueStore";

describe("queue duplicateRow", () => {
  beforeEach(() => useQueue.getState().clear());

  it("inserts an independent copy directly below the original", () => {
    const q = useQueue.getState();
    q.addRow({ sku: "A", product: { sku: "A" }, quantity: 12, copies: 3, templateId: "t1" });
    q.addRow({ sku: "B", product: { sku: "B" }, copies: 1, templateId: "t1" });
    const [a] = useQueue.getState().rows;

    const newId = useQueue.getState().duplicateRow(a!.id);
    const rows = useQueue.getState().rows;
    expect(rows.map((r) => r.sku)).toEqual(["A", "A", "B"]);
    expect(rows[1]!.id).toBe(newId);
    expect(rows[1]!.id).not.toBe(a!.id);
    expect(rows[1]).toMatchObject({ quantity: 12, copies: 3, templateId: "t1" });

    // editing the copy leaves the original alone
    useQueue.getState().updateRow(newId!, { copies: 5 });
    expect(useQueue.getState().rows[0]!.copies).toBe(3);
  });

  it("returns null for an unknown row", () => {
    expect(useQueue.getState().duplicateRow("nope")).toBeNull();
  });
});
