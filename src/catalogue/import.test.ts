import { describe, expect, it } from "vitest";
import type { Product } from "@/domain/product";
import {
  decodeCatalogueBytes,
  exportCatalogue,
  htmlToText,
  parseBatchJobs,
  parseCatalogue,
  searchProducts,
} from "@/catalogue";

describe("parseCatalogue — JSON", () => {
  it("imports valid entries and reports no issues", () => {
    const json = JSON.stringify([
      { sku: "A1", description: "Widget", category: "Hardware" },
      { sku: "B2", option1: "Black" },
    ]);
    const result = parseCatalogue(json, "json");
    expect(result.products).toHaveLength(2);
    expect(result.accepted).toBe(2);
    expect(result.issues).toHaveLength(0);
    expect(result.products[0]).toEqual({
      sku: "A1",
      description: "Widget",
      category: "Hardware",
    });
  });

  it("accepts a { products: [...] } wrapper", () => {
    const json = JSON.stringify({ products: [{ sku: "A1" }] });
    expect(parseCatalogue(json, "json").products).toHaveLength(1);
  });

  it("reports invalid entries with row-numbered messages", () => {
    const json = JSON.stringify([
      { sku: "A1" },
      { description: "no sku" }, // missing sku
      { sku: "   " }, // blank sku
      { sku: "X1", description: { nested: 1 } }, // wrong field type
    ]);
    const result = parseCatalogue(json, "json");
    expect(result.products.map((p) => p.sku)).toEqual(["A1"]);
    expect(result.issues).toHaveLength(3);
    expect(result.issues[0]!.row).toBe(2);
    expect(result.issues[0]!.message).toContain("Row 2");
    expect(result.issues[0]!.message).toContain("SKU");
    expect(result.issues[1]!.row).toBe(3);
    expect(result.issues[2]!.row).toBe(4);
    expect(result.issues[2]!.message).toContain("Row 4");
  });

  it("keeps the first occurrence of duplicate SKUs and lists later ones", () => {
    const json = JSON.stringify([
      { sku: "A1", description: "first" },
      { sku: "A1", description: "second" },
      { sku: "B2" },
    ]);
    const result = parseCatalogue(json, "json");
    expect(result.products).toHaveLength(2);
    expect(result.accepted).toBe(2);
    expect(result.duplicates).toEqual(["A1"]);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]!.row).toBe(2);
    expect(result.products.find((p) => p.sku === "A1")!.description).toBe("first");
  });

  it("treats SKUs case-insensitively as duplicates", () => {
    const result = parseCatalogue(JSON.stringify([{ sku: "A1" }, { sku: "a1" }]), "json");
    expect(result.products.map((p) => p.sku)).toEqual(["A1"]);
    expect(result.duplicates).toEqual(["a1"]);
  });

  it("preserves arbitrary field values verbatim", () => {
    const json = JSON.stringify([
      { sku: "A1", category: 42, material: true, weight: 3.5, binLocation: "A-01" },
    ]);
    expect(parseCatalogue(json, "json").products[0]).toEqual({
      sku: "A1",
      category: 42,
      material: true,
      weight: 3.5,
      binLocation: "A-01",
    });
  });

  it("coerces numbers/booleans in known string fields to strings", () => {
    const result = parseCatalogue(JSON.stringify([{ sku: "A1", description: 123, option1: true }]), "json");
    expect(result.products[0]).toEqual({ sku: "A1", description: "123", option1: "true" });
  });

  it("reports invalid JSON at the file level", () => {
    const result = parseCatalogue("{ not json", "json");
    expect(result.products).toHaveLength(0);
    expect(result.issues[0]!.row).toBeNull();
    expect(result.issues[0]!.message).toContain("Invalid JSON");
  });
});

describe("parseCatalogue — CSV", () => {
  it("round-trips values with embedded commas, quotes, and newlines", () => {
    const products: Product[] = [
      {
        sku: "R1",
        description: 'He said "hi", then\nleft',
        category: "Quotes, commas",
      },
      { sku: "R2", description: "Plain" },
    ];
    const csv = exportCatalogue(products, "csv");
    expect(parseCatalogue(csv, "csv").products).toEqual(products);
  });

  it("requires a sku column", () => {
    const result = parseCatalogue("description,category\nWidget,Hardware\n", "csv");
    expect(result.products).toHaveLength(0);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]!.row).toBeNull();
    expect(result.issues[0]!.message).toContain("sku");
  });

  it("accepts a case-insensitive sku header and omits empty cells", () => {
    const result = parseCatalogue("SKU,description,Category\nA1,Widget,\n", "csv");
    expect(result.products).toEqual([{ sku: "A1", description: "Widget" }]);
  });

  it("flags rows with an empty sku", () => {
    const result = parseCatalogue("sku,description\n,Widget\n", "csv");
    expect(result.products).toHaveLength(0);
    expect(result.issues[0]!.row).toBe(1);
    expect(result.issues[0]!.message).toContain("Row 1");
  });
});

describe("exportCatalogue / parseCatalogue — round-trip equality", () => {
  it("round-trips JSON with mixed value types verbatim", () => {
    const products: Product[] = [
      { sku: "A1", description: "Widget", category: 42, active: true },
      { sku: "B2", option1: "Black", weight: 3.5 },
    ];
    expect(parseCatalogue(exportCatalogue(products, "json"), "json").products).toEqual(products);
  });

  it("round-trips CSV string data", () => {
    const products: Product[] = [
      { sku: "A1", description: "Widget", category: "Hardware" },
      { sku: "B2", option1: "Black" },
    ];
    expect(parseCatalogue(exportCatalogue(products, "csv"), "csv").products).toEqual(products);
  });

  it("round-trips the demo catalogue in both formats", async () => {
    const { DEMO_PRODUCTS } = await import("@/catalogue/demo-data");
    expect(parseCatalogue(exportCatalogue(DEMO_PRODUCTS, "json"), "json").products).toEqual(DEMO_PRODUCTS);
    expect(parseCatalogue(exportCatalogue(DEMO_PRODUCTS, "csv"), "csv").products).toEqual(DEMO_PRODUCTS);
  });
});

describe("parseBatchJobs", () => {
  it("parses JSON rows, defaulting copies to 1 and leaving quantity absent", () => {
    const json = JSON.stringify([
      { sku: "A1", quantity: 5 },
      { sku: "B2" },
      { sku: "C3", copies: 3, templateId: "t1" },
    ]);
    const result = parseBatchJobs(json, "json");
    expect(result.rows).toHaveLength(3);
    expect(result.issues).toHaveLength(0);
    expect(result.rows[0]).toMatchObject({ sku: "A1", quantity: 5, copies: 1 });
    expect(result.rows[1]!.quantity).toBeUndefined();
    expect(result.rows[1]!.copies).toBe(1);
    expect(result.rows[2]).toMatchObject({ sku: "C3", copies: 3, templateId: "t1" });
  });

  it("parses CSV rows with empty cells omitted", () => {
    const csv = "sku,quantity,copies,templateId\nA1,5,,\nB2,,,t1\nC3,2,3,\n";
    const result = parseBatchJobs(csv, "csv");
    expect(result.rows).toHaveLength(3);
    expect(result.rows[0]).toMatchObject({ sku: "A1", quantity: 5, copies: 1 });
    expect(result.rows[1]!.quantity).toBeUndefined();
    expect(result.rows[1]!.copies).toBe(1);
    expect(result.rows[1]!.templateId).toBe("t1");
    expect(result.rows[2]).toMatchObject({ sku: "C3", quantity: 2, copies: 3 });
  });

  it("reports rows missing a sku", () => {
    const result = parseBatchJobs(JSON.stringify([{ sku: "A1" }, { quantity: 5 }]), "json");
    expect(result.rows).toHaveLength(1);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]!.row).toBe(2);
  });

  it("never treats batch rows as product data", () => {
    const result = parseBatchJobs(JSON.stringify([{ sku: "A1", quantity: 2 }]), "json");
    expect(result.rows[0]).not.toHaveProperty("description");
    expect(result.rows[0]).not.toHaveProperty("category");
  });
});

describe("parseCatalogue — web-shop / ERP CSV exports", () => {
  const HEADER = "Code,Product Name,Description,Option 1,Option 2,Option 3";

  it("maps Code, Product Name, Description and Option 1–3 headers", () => {
    const csv = `${HEADER}\r\nPIN-0610,MG Pin Only - Steel ,"<p>Steel &quot;MG&quot; pin.</p>",4.8mm (3/16),Truss,1.6 - 15.9\r\n`;
    const result = parseCatalogue(csv, "csv");
    expect(result.issues).toEqual([]);
    expect(result.products).toEqual([
      {
        sku: "PIN-0610",
        description: "MG Pin Only - Steel",
        longDescription: 'Steel "MG" pin.',
        option1: "4.8mm (3/16)",
        option2: "Truss",
        option3: "1.6 - 15.9",
      },
    ]);
  });

  it("uses Description as the description when there is no name column", () => {
    const result = parseCatalogue("Code,Description\nA1,Widget\n", "csv");
    expect(result.products).toEqual([{ sku: "A1", description: "Widget" }]);
  });

  it("omits empty options and skips blank lines", () => {
    const result = parseCatalogue(`${HEADER}\nA1,Widget,,Black,,\n,,,,,\nA2,Gadget,,,,\n`, "csv");
    expect(result.issues).toEqual([]);
    expect(result.products).toEqual([
      { sku: "A1", description: "Widget", option1: "Black" },
      { sku: "A2", description: "Gadget" },
    ]);
  });

  it("keeps the first of two rows with the same code and reports it", () => {
    const result = parseCatalogue(`${HEADER}\nH-1,First,,,,\nh-1,Second,,,,\n`, "csv");
    expect(result.products).toEqual([{ sku: "H-1", description: "First" }]);
    expect(result.duplicates).toEqual(["h-1"]);
  });

  it("does not search long descriptions", () => {
    const { products } = parseCatalogue(`${HEADER}\nA1,Widget,<p>Made of titanium</p>,,,\n`, "csv");
    expect(products[0]!.longDescription).toBe("Made of titanium");
    expect(searchProducts(products, "titanium")).toEqual([]);
    expect(searchProducts(products, "widget")).toHaveLength(1);
  });
});

describe("htmlToText", () => {
  it("turns blocks and list items into lines and decodes entities", () => {
    const html =
      '<p>Maumac<span>&reg;</span> caps&nbsp;&amp; inserts</p><ul><li>Black</li><li>White&#39;s</li></ul><p><a href="x"><strong>Range</strong></a></p>';
    expect(htmlToText(html)).toBe("Maumac® caps & inserts\n\n• Black\n• White's\n\nRange");
  });
});

describe("decodeCatalogueBytes", () => {
  it("decodes plain UTF-8 and drops a BOM", () => {
    const bytes = new TextEncoder().encode("﻿sku\nA1 ° Ø\n");
    expect(decodeCatalogueBytes(bytes)).toBe("sku\nA1 ° Ø\n");
  });

  it("reads Windows-1252 bytes mixed into UTF-8 text", () => {
    // "Maumac" + 0xAE (cp1252 ®) + " 90" + UTF-8 "°" + " " + 0x96 (cp1252 –)
    const bytes = Uint8Array.from([
      ...new TextEncoder().encode("Maumac"), 0xae,
      ...new TextEncoder().encode(" 90°"), 0x20, 0x96,
    ]);
    expect(decodeCatalogueBytes(bytes)).toBe("Maumac® 90° –");
  });
});
