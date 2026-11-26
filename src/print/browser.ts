import { buildPrintDocumentHtml } from "./document";
import type { PreparedLabel, PrintOptions, PrintProvider, PrintResult } from "./types";

/**
 * Prints via the browser's native print dialog through a same-origin hidden
 * iframe (preferred over `window.open`, which popup blockers intercept).
 */
export class BrowserPrintProvider implements PrintProvider {
  readonly id = "browser-print";
  readonly name = "Browser print";
  readonly kind = "print" as const;

  async print(labels: PreparedLabel[], options?: PrintOptions): Promise<PrintResult> {
    if (typeof document === "undefined" || typeof window === "undefined") {
      return { ok: false, detail: "Browser printing requires a DOM" };
    }
    const iframe = document.createElement("iframe");
    // Off-viewport but laid out: display:none would yield blank print output.
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    iframe.setAttribute("aria-hidden", "true");
    try {
      document.body.appendChild(iframe);
      const win = iframe.contentWindow;
      if (win === null) return { ok: false, detail: "Print frame unavailable" };
      const frameDoc = win.document;
      frameDoc.open();
      frameDoc.write(buildPrintDocumentHtml(labels, { title: options?.title }));
      frameDoc.close();
      win.focus();
      win.print();
      return { ok: true };
    } catch (error) {
      return { ok: false, detail: error instanceof Error ? error.message : String(error) };
    } finally {
      iframe.remove();
    }
  }
}
