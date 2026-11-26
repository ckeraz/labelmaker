import { describe, expect, it } from "vitest";
import { makeLabelJob } from "@/domain/product";
import { createBlankTemplate } from "@/domain/template";
import { BrowserPrintProvider } from "@/print";
import type { PreparedLabel } from "@/print";

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 62 50" width="62mm" height="50mm"><text x="2" y="8">QTY: 24</text></svg>';

function prepared(copies = 1): PreparedLabel {
  return {
    job: makeLabelJob({ product: { sku: "A" }, templateId: "tpl", copies }),
    template: createBlankTemplate({ name: "tpl", widthMm: 62, heightMm: 50 }),
    svg: SVG,
  };
}

/**
 * The provider prints through the hidden iframe's contentWindow, and jsdom
 * creates a fresh Window per frame. Decorate every frame window lazily via the
 * contentWindow getter so focus()/print() can be observed and steered.
 */
function decorateFrames(decorate: (win: Window) => void): () => void {
  const proto = HTMLIFrameElement.prototype as unknown as Record<string, unknown>;
  const desc = Object.getOwnPropertyDescriptor(proto, "contentWindow");
  const getter = desc?.get;
  if (typeof getter !== "function") throw new Error("contentWindow getter not found");
  Object.defineProperty(proto, "contentWindow", {
    configurable: true,
    get(this: HTMLIFrameElement) {
      const win = getter.call(this) as Window | null;
      if (win) decorate(win);
      return win;
    },
  });
  return () => {
    Object.defineProperty(proto, "contentWindow", desc ?? {});
  };
}

describe("BrowserPrintProvider", () => {
  it("focuses and prints the frame document, then removes the iframe", async () => {
    const calls: string[] = [];
    let writtenHtml = "";
    const restore = decorateFrames((win) => {
      win.focus = () => {
        calls.push("focus");
      };
      win.print = () => {
        calls.push("print");
        writtenHtml = win.document.documentElement.outerHTML;
      };
    });
    try {
      const provider = new BrowserPrintProvider();
      expect(provider.kind).toBe("print");
      const result = await provider.print([prepared(2)], { title: "Run 1" });
      expect(result).toEqual({ ok: true });
      expect(calls).toEqual(["focus", "print"]);
      expect(writtenHtml).toContain("<title>Run 1</title>");
      expect(writtenHtml).toContain(SVG);
      expect(document.querySelectorAll("iframe")).toHaveLength(0);
    } finally {
      restore();
    }
  });

  it("resolves ok:false with the message when printing fails, still cleaning up", async () => {
    const restore = decorateFrames((win) => {
      win.print = () => {
        throw new Error("printer offline");
      };
    });
    try {
      const result = await new BrowserPrintProvider().print([prepared()]);
      expect(result).toEqual({ ok: false, detail: "printer offline" });
      expect(document.querySelectorAll("iframe")).toHaveLength(0);
    } finally {
      restore();
    }
  });
});
