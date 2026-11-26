import { describe, expect, it } from "vitest";
import { makeLabelJob } from "./product";
import { createBlankTemplate } from "./template";
import {
  PRINT_HISTORY_CAP,
  TEMPLATE_VERSIONS_CAP,
  pushHistory,
  pushVersion,
  type PrintHistoryEntry,
} from "./history";

const entry = (n: number): PrintHistoryEntry => ({
  id: `h${n}`,
  at: n,
  output: "print",
  templateName: "T",
  job: makeLabelJob({
    product: { sku: `SKU-${n}` },
    runtimeData: { overrides: {} },
    templateId: "tpl",
    copies: 1,
  }),
});

describe("print history", () => {
  it("puts new entries first and caps the list", () => {
    const existing = Array.from({ length: PRINT_HISTORY_CAP }, (_, i) => entry(i));
    const next = pushHistory(existing, [entry(999)]);
    expect(next).toHaveLength(PRINT_HISTORY_CAP);
    expect(next[0]?.id).toBe("h999");
    expect(next.at(-1)?.id).toBe(`h${PRINT_HISTORY_CAP - 2}`);
  });
});

describe("template versions", () => {
  it("puts the newest version first and caps the list", () => {
    const template = createBlankTemplate({ name: "T", widthMm: 62, heightMm: 50, id: "tpl" });
    let versions = pushVersion([], { id: "v0", savedAt: 0, reason: "edit", template });
    for (let i = 1; i <= TEMPLATE_VERSIONS_CAP + 3; i++) {
      versions = pushVersion(versions, { id: `v${i}`, savedAt: i, reason: "edit", template });
    }
    expect(versions).toHaveLength(TEMPLATE_VERSIONS_CAP);
    expect(versions[0]?.id).toBe(`v${TEMPLATE_VERSIONS_CAP + 3}`);
  });
});
