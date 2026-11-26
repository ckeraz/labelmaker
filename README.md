# Labelmaker

Labelmaker is a browser-based label designer and printing app for
product catalogues. Scan or enter a SKU, choose a template, add an optional
packed quantity, and print a physical-size label. Design templates in the
same app and print batches from a file or directly from a Cin7 order.

- [Quick start](#quick-start)
- [Pack and Design modes](#pack-and-design-modes)
- [Import a catalogue](#import-a-catalogue)
- [Print a batch](#print-a-batch)
- [Bulk print labels from Cin7](#bulk-print-labels-from-cin7)
- [Printer setup](#printer-setup)
- [Backups and storage](#backups-and-storage)
- [Troubleshooting](#troubleshooting)
- [Development](#development)

## Quick start

Use Node.js 24.15 or newer in the Node 24 series with npm. This covers the app
and its test dependencies. Use a browser with IndexedDB support and an
OS-configured printer for physical labels.

From the Labelmaker directory, install the locked dependencies, build, and
start the server.

```sh
npm ci
npm run build
npm start
```

Open `http://localhost:3000/` and keep the server running while using the app.
On Windows, you can double-click [start-labelmaker.bat](start-labelmaker.bat)
to install and build on first run and start the server. After a code update,
run `start-labelmaker.bat rebuild` from Command Prompt. If dependencies
changed, run `npm ci` before rebuilding.

The first launch seeds a demo catalogue and six templates. Try a demo product
from **Products**, or import your own catalogue before scanning real SKUs.
Labelmaker requires no application account or database setup. For a dedicated
local station, you can bind the server to loopback with
`npm start -- --hostname 127.0.0.1`.

## Pack and Design modes

Use the header switch to change modes. Labelmaker remembers the choice locally.

- **Pack** is the default. Scan or type a SKU and press **Enter**, select the
  label template, and enter the packed quantity if needed. Use **Print** or
  press **Enter** in the quantity field. By default, a preview opens before
  printing and focus returns to the SKU field after printing. Use **Queue**
  for batches and **History** for reprints.
- **Design** provides a canvas, rulers, grid and snapping, layers, and an
  inspector. Use **Templates** to create, duplicate, import, or export a
  template as JSON. Set the label size and margins in millimetres, then add
  text, shapes, images, barcodes, or QR codes. Templates can bind to product
  fields and packed quantity and show elements conditionally.

Packed quantity is the number of units inside the package and can appear on
the label. **Copies** controls how many identical labels are produced. For
example, quantity 24 and copies 2 produces two labels that each show 24.
Packed quantity clears when the next SKU loads by default. Demo templates
include an optional quantity line that hides when the field is empty.

## Import a catalogue

JSON array (or `{"products": [...]}`) / CSV with a `sku` header column:

```json
[
  {
    "sku": "BRK-100-BLK",
    "description": "Heavy Duty Mounting Bracket",
    "option1": "Black",
    "option2": "100 mm",
    "option3": "Left Hand",
    "category": "Brackets",
    "material": "Stainless Steel",
    "binLocation": "A12"
  }
]
```

CSV headers are matched ignoring case and punctuation, so web-shop/ERP exports
import directly: `Code` → `sku`, `Option 1`–`Option 3` → `option1`–`option3`.
When a `Product Name` column exists it becomes `description` and a
`Description` column becomes `longDescription` (HTML converted to plain text;
kept for templates, not searched). Files may be UTF-8, Windows-1252 or a mix
of both.

Open **Products → Import catalogue** and choose a file, drag it in, or paste the
data. Imports merge into the catalogue unless **Replace existing catalogue** is switched on. Duplicate SKUs
within a file keep the first occurrence. The import reports duplicates and
validation errors with row numbers.

## Print a batch

Open **Queue** to add the current job or use **Import batch…** to paste JSON
or CSV. Each row resolves against the catalogue by SKU. The packed quantity
is optional, copies default to one, and an unknown template falls back to the
active template.

```json
[
  { "sku": "BRK-100-BLK", "quantity": 24, "copies": 2 },
  { "sku": "BRK-100-BLK", "copies": 1 }
]
```

```csv
sku,quantity,copies
BRK-100-BLK,24,2
BRK-100-BLK,,1
```

Review the jobs and use **Print all** or **Export PDF**. Browser printing
groups mixed label sizes into a separate run per size. PDF export keeps all
sizes in a single file with one physical-size page per label copy.

## Bulk print labels from Cin7

The [Cin7 bulk print userscript](userscripts/cin7-bulk-print.user.js) adds a
**Bulk Print Labels** button above the product grid on Cin7 order pages at
`go.cin7.com`.

### Set up Tampermonkey

1. Install the Tampermonkey browser extension and open its dashboard.
2. Choose **Create a new script**, replace the editor contents with the full
   contents of [cin7-bulk-print.user.js](userscripts/cin7-bulk-print.user.js),
   including the metadata header, then save and enable the script.
3. Start Labelmaker using the commands in [Quick start](#quick-start). The script defaults to
   `http://localhost:3000/`. If you run Labelmaker at a different address,
   update `LABELMAKER_URL` in the Tampermonkey editor and save again.
4. Open Labelmaker at that exact address in the same browser profile. Use
   **Products → Import catalogue** to load the products whose SKUs match
   Cin7's **Code** values.

### Print an order

1. Open or refresh a Cin7 order and click **Bulk Print Labels**. If the browser
   blocks the Labelmaker tab, allow pop-ups for `go.cin7.com` and try again.
2. Review the Labelmaker print queue, then print. Each transfer replaces the
   existing queue, so finish any pending jobs before sending another order.
   Labelmaker reports any SKUs it could not match to the catalogue.

The script queues one label per eligible order line. **Qty Dispatch** supplies
the packed quantity on the label when it is positive, with **Qty Ordered** as
the fallback. If neither is positive, the packed quantity is left blank.
Lines with no **Code**, codes starting with `startrack`, and codes containing
`freight` are skipped.

## Printer setup

Install the label printer through your operating system. In the browser print
dialog, select it and set the paper size to match the template. Use **Actual
size** or **100%** scale, set margins to zero where supported, and disable
browser headers and footers. Print a test label and measure it before running
a batch. **Settings → Printer** lets you show the printer's non-printable edge
on the design canvas.

For a dedicated station, make the label printer the OS default and test its
paper size and scaling in a normal print dialog first. To bypass the browser
dialog, launch Chrome or Edge with `--kiosk-printing`, or set Firefox's
`print.always_print_silent` preference. Turn off **Preview before printing**
in Labelmaker if you also want to skip the app preview.

Labelmaker uses the browser print dialog and OS printer drivers. PDF export
uses standard PDF fonts and may substitute a font for the one selected on the
canvas.

## Keyboard / scanner workflow

| Key | Action |
| --- | --- |
| `Enter` in SKU | load product, focus packed quantity |
| `Enter` in quantity | print (or preview, per settings) |
| `Ctrl/Cmd + P` | print current label |
| `Ctrl/Cmd + Shift + P` | print preview |
| `Ctrl/Cmd + K` | command palette |
| `Ctrl/Cmd + Z` / `Shift + Z` | undo / redo (gestures = one entry) |
| `Ctrl/Cmd + D / C / X / V` | duplicate / copy / cut / paste elements |
| `Arrows` / `Shift + Arrows` | nudge 0.5 mm / 5 mm |
| `Delete` | remove selected elements |
| `Escape` | clear selection, then clear current job |
| Double-click text | edit it in place (the quantity block edits packed quantity) |
| `?` | keyboard shortcut list |

Typing in the SKU box suggests matching products; `↑`/`↓` then `Enter` loads
one. Without arrowing, `Enter` loads exactly what was typed, so keyboard-wedge
barcode scanners work natively. Scanners that end with Tab, or wrap codes in
prefix/suffix characters, are handled in **Settings → Scanner**. The same
panel offers optional sounds for scans, unknown SKUs, and printing. Use the
settings gear to change the default template, quantity focus and retention,
and what stays in the workspace after printing.

## Backups and storage

- Storage is local to the browser profile and URL origin (scheme, host, and
  port) through IndexedDB. To move to another profile, address, or station,
  download a backup and restore it there. Labelmaker requests persistent
  storage on startup. Check its status in **Settings → Data & backups**.
- **Download backup** writes one JSON file with the catalogue, templates and
  their versions, images, settings and print history; **Restore** replaces
  everything from such a file (validated first).
- **Template versions**: a snapshot is kept before each editing session (at
  most one per 10 minutes) and whenever a template prints; the last 15 per
  template are restorable from **Templates → Version history…**.
- **Print history**: the last 200 printed/exported labels, each reprintable
  exactly (History tab).
- A crash screen (`src/app/error.tsx`) offers reload and a backup download.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Port 3000 is already in use | Stop the other server or run `npm start -- --port 3001`. Update the Cin7 script URL if you change ports. |
| Cin7 button is missing | Enable the userscript, check that you are on a Cin7 order with a product grid, and refresh the page. |
| A SKU is skipped or the catalogue looks empty | Check the Labelmaker address and browser profile, then confirm the Cin7 **Code** exists in that catalogue. |
| Labels print too small or get clipped | Check the template dimensions, driver paper size, scaling, and the printer's non-printable margins. |

## Development

Labelmaker uses Next.js 16, React 19, TypeScript, Tailwind CSS 4, Zustand,
and Zod. Run these commands from the repository root.

```sh
npm ci
npm run dev        # http://localhost:3000
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

Vitest covers catalogue import, templates and bindings, barcode rendering,
printing, persistence, and packing workflows. Playwright runs Chromium
smoke tests against the app and starts a dev server on port 3210 by default.
Set `E2E_PORT` to use another port. The test server needs a free local port.

Before rolling out an update, run the checks above, start the production
build with `npm start`, and test a label on the target printer. If the
station uses Cin7, run a representative order through the userscript and
verify the queue before printing. Back up the station's data before upgrading.

### Architecture

#### The fundamental data model

```
PRODUCT MASTER DATA            CURRENT PACKING/LABEL DATA     OUTPUT SETTINGS
sku, description, option1-3,   packed quantity (optional),    template
arbitrary fields               temporary field overrides      print copies
        +                               +                          =
                                  PRINTABLE LABEL
```

These three domains are never merged:

- **`Product`** (`src/domain/product.ts`) — permanent catalogue record. No
  quantity field. Arbitrary extra keys (`category`, `material`, `binLocation`, …)
  are preserved and bindable.
- **`LabelRuntimeData`** — transactional: `quantity?` (units inside the package
  being labelled) and `overrides` (label-only field edits). Never written back
  to the catalogue.
- **`LabelJob`** — `product` + `runtimeData` + `templateId` + `copies`.
  `copies` (identical physical labels) is fully independent from `quantity`
  (printed on each label) and never derived from it.

#### Template architecture

`LabelTemplate` (`src/domain/template.ts`): versioned JSON
(`TEMPLATE_SCHEMA_VERSION`, `migrateTemplate` upgrades v1 files), mm geometry,
margins (safe area), grid/snap settings, associations (SKU/category/family),
and an ordered element list (bottom → top stacking):

- `text` — `{{binding}}` content, typography in points, overflow modes
  (`wrap-shrink`, `wrap`, `clip`, `ellipsis`, `fixed`)
- `rectangle`, `line`, `image` (asset/data URL)
- `barcode` (Code 128, Code 39, EAN-13), `qrcode` (ECC L/M/Q/H)

**Binding** (`src/engine`) is a constrained expression language — never
JavaScript eval: `{{sku}}`, `{{quantity}}`, helpers like
`{{joinOptions option1 option2 option3 separator=" / "}}` (empty options
dropped: `Black / 100 mm`, never `Black /  / Left Hand`), `{{upper}}`,
`{{lower}}`, `{{default}}`, `{{number}}`, plus system fields `{{date}}`,
`{{time}}`.

**Conditional visibility** is structured (exists/missing/equals/contains/
gt/lt), so “visible when quantity exists” and “visible when category equals
Hardware” are first-class rules.

#### Printing architecture

`src/render/LabelSvg.tsx` is the single render path (canvas, preview, print,
PDF all share it — WYSIWYG by construction). `src/print`:

```ts
interface PrintProvider {
  id: string; name: string; kind: "print" | "export";
  print(labels: PreparedLabel[], options?: PrintOptions): Promise<PrintResult>;
}
```

- `BrowserPrintProvider` — hidden iframe + `@page { size: <w>mm <h>mm; margin: 0 }`,
  one physical-size page per copy, vector SVG embedded verbatim.
- `PdfExportProvider` / `exportLabelsToPdf` — jsPDF + svg2pdf.js, vector PDF,
  one page per copy, page size = label size in points (`mmToPt`).
  Mixed label sizes in one PDF are supported (per-label MediaBox).

`PreparedLabel = { job, template, svg }` carries the already-rendered SVG;
copy expansion (`job.copies`) happens in the print layer. Add a provider (QZ
Tray, Zebra, Brother, WebUSB…) by implementing `PrintProvider` and registering
it in `src/state/printStore.ts`'s `providers` map — nothing else changes.

#### Persistence

`src/storage` defines `StorageProvider` (products, templates, settings, assets,
recents, last template). `IndexedDbStorageProvider` (idb) is the default;
`MemoryStorageProvider` backs tests and index-less environments. Swap in a REST
/ ERP / PIM backend by implementing the same interface — the UI never touches
storage directly.

#### Adding an API/ERP product source

Implement `ProductSource` (`src/catalogue/source.ts`):

```ts
interface ProductSource {
  findBySku(sku: string): Promise<Product | null>;
  search(query: string, limit?: number): Promise<Product[]>;
  list(): Promise<Product[]>;
  count(): Promise<number>;
  upsert(product: Product): Promise<void>;
  remove(sku: string): Promise<void>;
  replaceAll(products: Product[]): Promise<void>;
}
```

Then pass it into `useCatalogue.getState().bootstrap(storage, new ApiProductSource())`
in `src/state/bootstrap.ts`. The UI is agnostic to where products come from.

#### Major directories

```
src/domain/      product/runtime/job model, template schema + migration,
                 binding context, mm/pt units, settings
src/engine/      binding resolution, helpers, conditional visibility,
                 text layout (wrap/shrink/ellipsis/clip)
src/catalogue/   ProductSource, LocalJsonProductSource, JSON/CSV import/export,
                 fuzzy search, demo catalogue
src/storage/     StorageProvider + IndexedDB/memory implementations
src/barcode/     Code 128 / Code 39 / EAN-13 / QR encoders (module grids)
src/render/      LabelSvg — the single SVG render path (mm user units)
src/print/       PrintProvider, browser print document, vector PDF export
src/state/       zustand stores: catalogue, job (current label), editor
                 (undo/redo), templates (autosave), queue, print, settings
src/components/  app shell, design canvas (drag/resize/rotate/snap/rulers),
                 inspector, side panels, print preview, command palette, ui kit
src/data/        demo templates (seeded on first run)
```

## Known limitations

- Template associations can be stored by SKU, category, or family. Choose the
  template manually in the toolbar.
- The guide lines added during a design session are per-session.
- Barcode support covers Code 128, Code 39, EAN-13, and QR.
## License

No license is currently specified.
