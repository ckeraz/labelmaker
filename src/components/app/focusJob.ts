/**
 * After a product loads, move focus to the quantity box (Pack mode) or keep
 * it in the SKU box when the quantity box isn't on screen (Design mode, or
 * the setting is off).
 */
export function focusAfterProductLoad(focusQuantity: boolean) {
  window.requestAnimationFrame(() => {
    const qty = focusQuantity ? document.getElementById("qty-input") : null;
    (qty ?? document.getElementById("sku-input"))?.focus();
  });
}
