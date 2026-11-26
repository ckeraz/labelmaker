import {
  batchJobRowSchema,
  productField,
  productSchema,
  type BatchJobRow,
  type Product,
} from "@/domain/product";

export type CatalogFormat = "json" | "csv";

export interface ImportIssue {
  /** 1-based data row (CSV header excluded); null for file-level problems. */
  row: number | null;
  message: string;
}

export interface ImportResult {
  products: Product[];
  issues: ImportIssue[];
  /** SKU of each dropped duplicate row (first occurrence is kept). */
  duplicates: string[];
  accepted: number;
}

export interface BatchImportResult {
  rows: BatchJobRow[];
  issues: ImportIssue[];
}

/** Known product string fields; numbers/booleans here are coerced to strings. */
const STRING_FIELDS = new Set(["description", "option1", "option2", "option3"]);

const rowLabel = (row: number | null): string => (row === null ? "" : `Row ${row}: `);

type BuildOutcome = { product: Product } | { issue: ImportIssue };

/**
 * Turn one raw entry into a validated Product. SKU is preserved verbatim
 * (only normalised for lookup elsewhere); numbers/booleans in known string
 * fields are coerced to strings; arbitrary fields keep their raw values.
 */
function buildProduct(raw: Record<string, unknown>, row: number | null): BuildOutcome {
  const rawSku = raw.sku;
  if (typeof rawSku !== "string" || rawSku.trim() === "") {
    return { issue: { row, message: `${rowLabel(row)}SKU must be a non-empty string` } };
  }
  const product: Product = { sku: rawSku };
  for (const [key, value] of Object.entries(raw)) {
    if (key === "sku") continue;
    if (STRING_FIELDS.has(key)) {
      if (value === undefined || value === null) continue;
      product[key] =
        typeof value === "number" || typeof value === "boolean" ? String(value) : value;
    } else {
      product[key] = value;
    }
  }
  const parsed = productSchema.safeParse(product);
  if (!parsed.success) {
    return { issue: { row, message: `${rowLabel(row)}${zodMessage(parsed.error)}` } };
  }
  return { product };
}

/** RFC 4180 reader: quoted fields, embedded commas/quotes/newlines, CRLF or LF. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i]!;
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
        } else {
          inQuotes = false;
          i++;
        }
      } else {
        field += c;
        i++;
      }
    } else if (c === '"') {
      inQuotes = true;
      i++;
    } else if (c === ",") {
      row.push(field);
      field = "";
      i++;
    } else if (c === "\r" && text[i + 1] === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 2;
    } else if (c === "\n" || c === "\r") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
    } else {
      field += c;
      i++;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Bare array, or an object holding the array under one of `keys`. */
function asArray(data: unknown, keys: readonly string[]): unknown[] | null {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    for (const key of keys) {
      const v = (data as Record<string, unknown>)[key];
      if (Array.isArray(v)) return v;
    }
  }
  return null;
}

function parseJson(text: string, keys: readonly string[], issues: ImportIssue[]): unknown[] | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    issues.push({ row: null, message: `Invalid JSON: ${(err as Error).message}` });
    return null;
  }
  const arr = asArray(data, keys);
  if (!arr) {
    issues.push({ row: null, message: `Expected an array or { ${keys[0]}: [...] }` });
  }
  return arr;
}

type RawEntry = { row: number; raw: Record<string, unknown> };

function extractJsonEntries(text: string, issues: ImportIssue[]): RawEntry[] {
  const arr = parseJson(text, ["products"], issues);
  if (!arr) return [];
  const entries: RawEntry[] = [];
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    const row = i + 1;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      issues.push({ row, message: `${rowLabel(row)}expected an object` });
      continue;
    }
    entries.push({ row, raw: item as Record<string, unknown> });
  }
  return entries;
}

/** Header comparison key: case, spaces and punctuation ignored ("Option 1" → "option1"). */
const headerKey = (header: string): string => header.toLowerCase().replace(/[^a-z0-9]/g, "");

const SKU_HEADERS = ["sku", "code", "productcode", "itemcode"];
const NAME_HEADERS = ["productname", "name", "title"];
const OPTION_HEADERS: Record<string, string> = {
  option1: "option1",
  option2: "option2",
  option3: "option3",
};
/** Fields that may hold HTML (e.g. web-shop exports); converted to plain text. */
const TEXT_FIELDS = new Set(["description", "longDescription"]);

/**
 * Map CSV headers to product fields. Accepts the app's own export plus common
 * ERP/web-shop exports: `Code` → sku, `Option 1` → option1, and when a
 * `Product Name` column exists it becomes `description` (the short label
 * text) while a `Description` column becomes `longDescription`.
 * Unrecognised headers keep their trimmed name as an arbitrary field.
 */
function mapCsvHeader(header: string[]): { fields: string[]; skuIdx: number } {
  const keys = header.map(headerKey);
  let skuIdx = -1;
  for (const alias of SKU_HEADERS) {
    skuIdx = keys.indexOf(alias);
    if (skuIdx !== -1) break;
  }
  const nameIdx = keys.findIndex((k) => NAME_HEADERS.includes(k));
  const used = new Set<string>();
  const fields = header.map((raw, i) => {
    const key = keys[i]!;
    let field = raw;
    if (i === skuIdx) field = "sku";
    else if (i === nameIdx) field = "description";
    else if (key === "description") field = nameIdx === -1 ? "description" : "longDescription";
    else if (key === "longdescription") field = "longDescription";
    else if (OPTION_HEADERS[key]) field = OPTION_HEADERS[key];
    if (field !== raw && used.has(field)) field = raw; // never let two columns collide
    used.add(field);
    return field;
  });
  return { fields, skuIdx };
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", emsp: " ", ensp: " ",
  reg: "®", copy: "©", trade: "™", deg: "°", ndash: "–", mdash: "—", bull: "•",
  hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", times: "×",
  plusmn: "±", micro: "µ", frac12: "½", frac14: "¼", frac34: "¾",
  Oslash: "Ø", oslash: "ø", ccedil: "ç", Ccedil: "Ç", eacute: "é", uuml: "ü",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi, (match, name: string) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[name] ?? match;
  });
}

const looksLikeHtml = (text: string): boolean => /<\/?[a-z][a-z0-9]*(\s[^>]*)?\/?>/i.test(text);

/** Convert an HTML fragment to plain text: block ends become line breaks, tags dropped, entities decoded. */
export function htmlToText(html: string): string {
  const text = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<(ul|ol)(\s[^>]*)?>/gi, "\n")
    .replace(/<li(\s[^>]*)?>/gi, "• ")
    .replace(/<\/(p|div|li|ul|ol|h[1-6]|section|main|tr)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  return decodeEntities(text)
    .split("\n")
    .map((line) => line.replace(/[ \t\u00a0\u2003\u2002]+/g, " ").trim())
    .filter((line, i, lines) => line !== "" || (i > 0 && lines[i - 1] !== ""))
    .join("\n")
    .trim();
}

function cleanCell(field: string, cell: string): string {
  if (TEXT_FIELDS.has(field) && looksLikeHtml(cell)) return htmlToText(cell);
  if (field === "sku") return cell;
  return STRING_FIELDS.has(field) || TEXT_FIELDS.has(field) ? cell.trim() : cell;
}

function extractCsvEntries(text: string, issues: ImportIssue[]): RawEntry[] {
  const grid = parseCsv(text);
  if (grid.length === 0) {
    issues.push({ row: null, message: "CSV is empty" });
    return [];
  }
  const header = grid[0]!.map((h) => h.trim());
  const { fields, skuIdx } = mapCsvHeader(header);
  if (skuIdx === -1) {
    issues.push({ row: null, message: "Missing required 'sku' (or 'code') column" });
    return [];
  }
  const entries: RawEntry[] = [];
  for (let r = 1; r < grid.length; r++) {
    const cells = grid[r]!;
    // Skip blank lines (e.g. a trailing empty row in a spreadsheet export).
    if (cells.every((c) => c.trim() === "")) continue;
    const raw: Record<string, unknown> = {};
    for (let c = 0; c < fields.length; c++) {
      const key = fields[c]!;
      if (key === "") continue;
      const cell = cleanCell(key, cells[c] ?? "");
      if (cell === "") continue;
      raw[key] = cell;
    }
    entries.push({ row: r, raw });
  }
  return entries;
}

let cp1252Table: string[] | null = null;
const utf8Encoder = new TextEncoder();

/** UTF-8 bytes for each Windows-1252 byte 0x80–0xFF. */
function cp1252Utf8(byte: number): Uint8Array {
  if (!cp1252Table) {
    const decoder = new TextDecoder("windows-1252");
    cp1252Table = Array.from({ length: 128 }, (_, i) => decoder.decode(Uint8Array.of(0x80 + i)));
  }
  return utf8Encoder.encode(cp1252Table[byte - 0x80]!);
}

/** Length of the valid UTF-8 sequence starting at `i`, or 0 if the bytes there are not valid UTF-8. */
function utf8SequenceLength(bytes: Uint8Array, i: number): number {
  const b0 = bytes[i]!;
  const cont = (j: number, lo = 0x80, hi = 0xbf) => {
    const b = bytes[i + j];
    return b !== undefined && b >= lo && b <= hi;
  };
  if (b0 >= 0xc2 && b0 <= 0xdf) return cont(1) ? 2 : 0;
  if (b0 >= 0xe0 && b0 <= 0xef) {
    const lo = b0 === 0xe0 ? 0xa0 : 0x80;
    const hi = b0 === 0xed ? 0x9f : 0xbf;
    return cont(1, lo, hi) && cont(2) ? 3 : 0;
  }
  if (b0 >= 0xf0 && b0 <= 0xf4) {
    const lo = b0 === 0xf0 ? 0x90 : 0x80;
    const hi = b0 === 0xf4 ? 0x8f : 0xbf;
    return cont(1, lo, hi) && cont(2) && cont(3) ? 4 : 0;
  }
  return 0;
}

/**
 * Decode an imported file. UTF-8 is expected, but spreadsheet/ERP exports are
 * often Windows-1252 or a mix of both (e.g. "°" as UTF-8 next to "®" as a
 * single 0xAE byte). Valid UTF-8 sequences are kept; any other byte is read
 * as Windows-1252 instead of becoming "�". A leading BOM is dropped.
 */
export function decodeCatalogueBytes(input: ArrayBuffer | Uint8Array): string {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    const out: number[] = [];
    for (let i = 0; i < bytes.length; ) {
      const b = bytes[i]!;
      if (b < 0x80) {
        out.push(b);
        i++;
        continue;
      }
      const len = utf8SequenceLength(bytes, i);
      if (len > 0) {
        for (let j = 0; j < len; j++) out.push(bytes[i + j]!);
        i += len;
      } else {
        for (const x of cp1252Utf8(b)) out.push(x);
        i++;
      }
    }
    text = new TextDecoder("utf-8").decode(Uint8Array.from(out));
  }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function zodMessage(err: { issues: Array<{ message: string }> }): string {
  return err.issues.map((i) => i.message).join("; ") || "invalid row";
}

export function parseCatalogue(text: string, format: CatalogFormat): ImportResult {
  const issues: ImportIssue[] = [];
  const duplicates: string[] = [];
  const products: Product[] = [];
  const seen = new Set<string>();

  const entries =
    format === "json" ? extractJsonEntries(text, issues) : extractCsvEntries(text, issues);

  for (const { row, raw } of entries) {
    const outcome = buildProduct(raw, row);
    if ("issue" in outcome) {
      issues.push(outcome.issue);
      continue;
    }
    const product = outcome.product;
    const key = product.sku.trim().toLowerCase();
    if (seen.has(key)) {
      duplicates.push(product.sku);
      issues.push({
        row,
        message: `${rowLabel(row)}duplicate SKU "${product.sku}" (kept first occurrence)`,
      });
      continue;
    }
    seen.add(key);
    products.push(product);
  }

  return { products, issues, duplicates, accepted: products.length };
}

export function parseBatchJobs(text: string, format: CatalogFormat): BatchImportResult {
  const issues: ImportIssue[] = [];
  const rows: BatchJobRow[] = [];

  if (format === "json") {
    const arr = parseJson(text, ["rows", "jobs", "items", "batch"], issues);
    if (!arr) return { rows, issues };
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      const row = i + 1;
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        issues.push({ row, message: `${rowLabel(row)}expected an object` });
        continue;
      }
      const parsed = batchJobRowSchema.safeParse(item);
      if (!parsed.success) {
        issues.push({ row, message: `${rowLabel(row)}${zodMessage(parsed.error)}` });
        continue;
      }
      rows.push(parsed.data as BatchJobRow);
    }
    return { rows, issues };
  }

  const grid = parseCsv(text);
  if (grid.length === 0) {
    issues.push({ row: null, message: "CSV is empty" });
    return { rows, issues };
  }
  const header = grid[0]!.map((h) => h.trim().toLowerCase());
  const skuIdx = header.indexOf("sku");
  if (skuIdx === -1) {
    issues.push({ row: null, message: "Missing required 'sku' column" });
    return { rows, issues };
  }
  const qtyIdx = header.indexOf("quantity");
  const copiesIdx = header.indexOf("copies");
  const tplIdx = header.indexOf("templateid");
  for (let r = 1; r < grid.length; r++) {
    const cells = grid[r]!;
    const raw: Record<string, unknown> = { sku: cells[skuIdx] ?? "" };
    const qty = qtyIdx === -1 ? "" : (cells[qtyIdx] ?? "");
    if (qty !== "") raw.quantity = qty;
    const copies = copiesIdx === -1 ? "" : (cells[copiesIdx] ?? "");
    if (copies !== "") raw.copies = copies;
    const tpl = tplIdx === -1 ? "" : (cells[tplIdx] ?? "");
    if (tpl !== "") raw.templateId = tpl;
    const parsed = batchJobRowSchema.safeParse(raw);
    if (!parsed.success) {
      issues.push({ row: r, message: `${rowLabel(r)}${zodMessage(parsed.error)}` });
      continue;
    }
    rows.push(parsed.data as BatchJobRow);
  }
  return { rows, issues };
}

function unionOfKeys(products: Product[]): string[] {
  const set = new Set<string>();
  for (const p of products) for (const k of Object.keys(p)) set.add(k);
  return [...set].sort((a, b) =>
    a === "sku" ? -1 : b === "sku" ? 1 : a < b ? -1 : a > b ? 1 : 0,
  );
}

export function exportCatalogue(products: Product[], format: CatalogFormat): string {
  if (format === "json") return JSON.stringify(products, null, 2);
  const keys = unionOfKeys(products);
  const lines = [keys.map(csvCell).join(",")];
  for (const p of products) {
    lines.push(keys.map((k) => csvCell(productField(p, k) ?? "")).join(","));
  }
  return lines.join("\n");
}
