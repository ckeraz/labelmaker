import { describe, expect, it } from "vitest";
import {
  cloneTemplate,
  createBlankTemplate,
  createTextElement,
  deserializeTemplate,
  labelTemplateSchema,
  migrateTemplate,
  quantityVisibility,
  serializeTemplate,
  TEMPLATE_SCHEMA_VERSION,
} from "./template";
import { LABEL_PRESETS, mmToPt, ptToMm, orientationOf, findLabelPreset } from "./units";

describe("template serialization", () => {
  it("round-trips a template with elements and conditional visibility", () => {
    const template = createBlankTemplate({ name: "T", widthMm: 62, heightMm: 50 });
    template.elements.push(
      createTextElement({
        id: "quantity",
        content: "QTY: {{quantity}}",
        visibility: quantityVisibility,
      }),
    );
    const restored = deserializeTemplate(serializeTemplate(template));
    expect(restored).toEqual(template);
    expect(restored.elements[0]?.visibility).toEqual({
      kind: "fieldExists",
      field: "quantity",
    });
    expect(restored.schemaVersion).toBe(TEMPLATE_SCHEMA_VERSION);
  });

  it("rejects templates that are not JSON objects", () => {
    expect(() => deserializeTemplate("[]")).toThrow(/JSON object/);
    expect(() => deserializeTemplate("not json")).toThrow(/valid JSON/);
  });
});

describe("template migration", () => {
  it("upgrades legacy v1 visibility and element defaults", () => {
    const legacy = {
      id: "old",
      name: "Legacy",
      widthMm: 50,
      heightMm: 30,
      elements: [
        {
          id: "quantity",
          type: "text",
          content: "QTY: {{quantity}}",
          xMm: 3,
          yMm: 3,
          widthMm: 44,
          heightMm: 6,
          fontSizePt: 11,
          fontWeight: 700,
          visibility: { field: "quantity", condition: "exists" },
        },
        {
          id: "cat",
          type: "text",
          content: "{{category}}",
          xMm: 3,
          yMm: 10,
          widthMm: 44,
          heightMm: 5,
          visibility: { field: "category", condition: "equals", value: "Hardware" },
        },
      ],
    };
    const migrated = migrateTemplate(legacy);
    expect(migrated.schemaVersion).toBe(TEMPLATE_SCHEMA_VERSION);
    expect(migrated.elements[0]?.visibility).toEqual({
      kind: "fieldExists",
      field: "quantity",
    });
    expect(migrated.elements[1]?.visibility).toEqual({
      kind: "fieldEquals",
      field: "category",
      value: "Hardware",
    });
    const text0 = migrated.elements[0];
    if (text0?.type === "text") {
      expect(text0.style.fontSizePt).toBe(11);
      expect(text0.style.fontWeight).toBe(700);
    } else {
      throw new Error("expected text element");
    }
    expect(labelTemplateSchema.safeParse(migrated).success).toBe(true);
  });

  it("refuses templates from a newer schema version", () => {
    expect(() => migrateTemplate({ schemaVersion: 99, name: "x" })).toThrow(/newer/);
  });

  it("reports invalid geometry with the offending path", () => {
    const bad = {
      schemaVersion: TEMPLATE_SCHEMA_VERSION,
      id: "t",
      name: "Bad",
      description: "",
      widthMm: 62,
      heightMm: 50,
      marginMm: { top: 2, right: 2, bottom: 2, left: 2 },
      background: null,
      gridSizeMm: 1,
      snapToGrid: true,
      snapToElements: true,
      favorite: false,
      associations: { skus: [], categories: [], families: [] },
      createdAt: 1,
      updatedAt: 1,
      elements: [
        {
          id: "e",
          type: "text",
          name: "e",
          xMm: 3,
          yMm: 3,
          widthMm: -5,
          heightMm: 5,
          rotationDeg: 0,
          locked: false,
          hidden: false,
          opacity: 1,
          visibility: { kind: "always" },
          content: "x",
          style: {
            fontFamily: "Arial",
            fontSizePt: 9,
            fontWeight: 400,
            italic: false,
            underline: false,
            textAlign: "left",
            verticalAlign: "top",
            lineHeight: 1.2,
            letterSpacingPt: 0,
            color: "#000",
            overflow: "wrap",
            minFontSizePt: 5,
            paddingMm: 0,
            background: null,
          },
        },
      ],
    };
    expect(() => migrateTemplate(bad)).toThrow(/Invalid label template/);
    expect(() => migrateTemplate(bad)).toThrow(/widthMm/);
  });

  it("cloneTemplate is a deep copy", () => {
    const template = createBlankTemplate({ name: "T", widthMm: 62, heightMm: 50 });
    template.elements.push(createTextElement({ content: "A" }));
    const copy = cloneTemplate(template);
    copy.elements[0]!.xMm = 99;
    expect(template.elements[0]!.xMm).not.toBe(99);
  });
});

describe("physical units", () => {
  it("converts mm to points and back (1 pt = 1/72 in)", () => {
    expect(mmToPt(25.4)).toBeCloseTo(72, 6);
    expect(ptToMm(72)).toBeCloseTo(25.4, 6);
    expect(ptToMm(mmToPt(62))).toBeCloseTo(62, 9);
  });

  it("knows the standard label presets", () => {
    expect(LABEL_PRESETS.length).toBeGreaterThanOrEqual(13);
    expect(findLabelPreset(62, 50)?.id).toBe("62x50");
    expect(findLabelPreset(40, 30)).toBeDefined();
    expect(findLabelPreset(41, 30)).toBeUndefined();
    expect(orientationOf(62, 50)).toBe("landscape");
    expect(orientationOf(50, 62)).toBe("portrait");
  });
});
