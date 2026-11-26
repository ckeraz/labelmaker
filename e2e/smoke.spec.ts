import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

/**
 * Smoke tests for the packing-bench workflow: scan → quantity → print → next,
 * plus PDF export, reprint, scanner cleanup and backups.
 *
 * Real printing can't run in CI, so every frame's `window.print` is replaced
 * with a counter. Everything up to that call (job building, rendering, the
 * print document, history) is the real code path.
 */

const SKU = "BRK-100-BLK";

async function openApp(page: Page) {
  await page.addInitScript(() => {
    const top = window.top as Window & { __prints?: number };
    window.print = () => {
      top.__prints = (top.__prints ?? 0) + 1;
    };
  });
  await page.goto("/");
  await expect(page.locator("#sku-input")).toBeFocused();
}

async function scan(page: Page, value: string) {
  await page.locator("#sku-input").fill(value);
  await page.locator("#sku-input").press("Enter");
}

async function turnOffPreview(page: Page) {
  await page.getByRole("button", { name: "Settings" }).click();
  const toggle = page.getByRole("switch", { name: "Preview before printing" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Escape");
}

const printCount = (page: Page) =>
  page.evaluate(() => (window as Window & { __prints?: number }).__prints ?? 0);

test("scan → quantity → Enter prints, records history and returns to the SKU box", async ({ page }) => {
  await openApp(page);
  await turnOffPreview(page);

  await scan(page, SKU);
  await expect(page.locator(".canvas-strip")).toContainText(SKU);
  const qty = page.locator("#qty-input");
  await expect(qty).toBeFocused();
  await qty.fill("24");
  await qty.press("Enter");

  await expect.poll(() => printCount(page)).toBe(1);
  // Default after-print behaviour: cleared and ready for the next scan.
  await expect(page.locator("#sku-input")).toBeFocused();
  await expect(page.getByText("No product selected")).toBeVisible();

  await expect(page.getByRole("status").filter({ hasText: "Sent to printer" })).toContainText(`${SKU} × 1 · QTY 24`);

  await page.getByRole("button", { name: "History", exact: true }).click();
  const entry = page.locator("li").filter({ hasText: SKU }).first();
  await expect(entry).toContainText("Qty 24");
  await expect(entry).toContainText("1 copy");

  await entry.getByRole("button", { name: "Reprint" }).click();
  await expect.poll(() => printCount(page)).toBe(2);
});

test("unknown SKU shows an error and keeps focus for a rescan", async ({ page }) => {
  await openApp(page);
  await scan(page, "NOPE-000");
  await expect(page.locator(".scan-error")).toContainText("No product found");
  await expect(page.locator("#sku-input")).toBeFocused();
});

test("scanner wrapper characters are stripped when configured", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Scanner" }).click();
  await page.getByLabel("Prefix to remove").fill("*");
  await page.getByLabel("Suffix to remove").fill("*");
  await page.keyboard.press("Escape");

  await scan(page, `*${SKU}*`);
  await expect(page.locator(".canvas-strip")).toContainText(SKU);
});

test("typing shows suggestions and arrow + Enter loads the chosen product", async ({ page }) => {
  await openApp(page);
  await page.locator("#sku-input").fill("brk");
  const options = page.getByRole("option");
  await expect(options.first()).toBeVisible();
  const second = (await options.nth(1).locator(".scan-suggestion-sku").textContent())!.trim();
  await page.locator("#sku-input").press("ArrowDown");
  await page.locator("#sku-input").press("ArrowDown");
  await page.locator("#sku-input").press("Enter");
  await expect(page.locator(".canvas-strip")).toContainText(second);
});

test("print preview exports a PDF named after the SKU", async ({ page }) => {
  await openApp(page);
  await scan(page, SKU);
  await page.getByRole("button", { name: "Preview" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Print preview" });
  await expect(dialog).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Export PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`${SKU}.pdf`);
  const bytes = await readFile((await download.path())!);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
});

test("a backup download contains the catalogue and templates", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Data & backups" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download backup" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^labelmaker-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(backup.app).toBe("labelmaker");
  expect(backup.products.some((p: { sku: string }) => p.sku === SKU)).toBe(true);
  expect(backup.templates.length).toBeGreaterThan(0);
});

test("double-clicking text edits it in place (Design mode)", async ({ page }) => {
  await openApp(page);
  await page.getByRole("radio", { name: "Design" }).click();
  const hit = page.locator('[data-el]').filter({ has: page.locator("title", { hasText: "Double-click to edit text" }) }).first();
  await hit.dblclick({ force: true });
  const box = page.locator("#inline-text-input");
  await expect(box).toBeFocused();
  await box.fill("Edited on the canvas");
  await box.press("Enter");
  await expect(box).toBeHidden();
  await expect(page.locator(".canvas-surface svg text").filter({ hasText: "Edited on the canvas" })).toHaveCount(1);
});

test("Pack mode hides design tools; Design mode shows them", async ({ page }) => {
  await openApp(page);
  // Pack is the default: no rulers, no inspector, no undo.
  await expect(page.getByRole("radio", { name: "Pack" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("button", { name: "Undo (Ctrl+Z)" })).toHaveCount(0);
  await expect(page.locator("#qty-input")).toBeVisible();
  await expect(page.getByRole("button", { name: "Elements", exact: true })).toHaveCount(0);

  await page.getByRole("radio", { name: "Design" }).click();
  await expect(page.getByRole("button", { name: "Undo (Ctrl+Z)" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Template settings" })).toBeVisible();
  await expect(page.locator("#qty-input")).toHaveCount(0);

  // The choice survives a reload.
  await page.reload();
  await expect(page.getByRole("radio", { name: "Design" })).toHaveAttribute("aria-checked", "true");
});

test("the print queue opens at full width with every column", async ({ page }) => {
  await openApp(page);
  await scan(page, SKU);
  await page.locator("#qty-input").fill("6");
  await page.getByRole("button", { name: "Add to queue" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added to the print queue" })).toBeVisible();

  await page.getByRole("button", { name: /^Queue/ }).click();
  const table = page.locator(".queue-table");
  await expect(table).toBeVisible();
  for (const column of ["SKU", "Description", "Packed qty", "Copies", "Template"]) {
    await expect(table.getByRole("columnheader", { name: new RegExp(column) })).toBeVisible();
  }
  await expect(page.getByLabel(`Packed quantity for ${SKU}`)).toHaveValue("6");
  await page.getByRole("button", { name: "Back to label" }).click();
  await expect(table).toBeHidden();
});

test("dragging an element from the palette places it on the label", async ({ page }) => {
  await openApp(page);
  await page.getByRole("radio", { name: "Design" }).click();
  await page.getByRole("button", { name: "Elements", exact: true }).click();
  const before = await page.locator("[data-el]").count();
  await page.locator(".insert-tile", { hasText: "QR code" }).dragTo(page.locator(".canvas-surface svg").first());
  await expect(page.locator("[data-el]")).toHaveCount(before + 1);
  // The new element is selected and shown in the inspector.
  await expect(page.locator(".element-type-badge")).toHaveText("QR code");
});
