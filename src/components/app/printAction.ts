import { usePrint } from "@/state/printStore";
import { useSettings } from "@/state/settingsStore";

/** Use the same print preference from every print button and keyboard path. */
export async function printCurrentLabel() {
  const settings = useSettings.getState().settings;
  if (settings.showPrintPreviewBeforePrint) {
    usePrint.getState().setPreviewOpen(true);
    return;
  }
  const result = await usePrint.getState().printCurrent();
  if (result.ok && settings.afterPrint === "clear-and-focus-sku") {
    document.getElementById("sku-input")?.focus();
  }
}
