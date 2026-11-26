// ==UserScript==
// @name         Cin7 → Labelmaker bulk print
// @namespace    labelmaker
// @version      1.0.0
// @description  Adds a "Bulk Print Labels" button to Cin7 orders that sends every line's Code + Qty Dispatch to Labelmaker's print queue.
// @match        https://go.cin7.com/Cloud/TransactionEntry/TransactionEntry.aspx*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  "use strict";

  /** Where Labelmaker runs. Its catalogue lives in this origin's browser storage. */
  const LABELMAKER_URL = "http://localhost:3000/";
  /** Reuse one Labelmaker tab instead of opening a new one per click. */
  const TAB_NAME = "labelmaker";
  /** Order lines that never get a label (freight, fees…). Matched against Code. */
  const SKIP_CODES = [/^startrack/i, /freight/i];

  const BUTTON_ID = "labelmaker-bulk-print";

  /** Value of a row's hidden data input, e.g. name="Code". */
  function field(row, name) {
    const input = row.querySelector(`input[name="${name}"]`);
    return input ? input.value.trim() : "";
  }

  function readLines() {
    const lines = [];
    for (const row of document.querySelectorAll("#StockGrid tr")) {
      const sku = field(row, "Code");
      if (!sku || SKIP_CODES.some((re) => re.test(sku))) continue;
      // Qty Dispatch, falling back to Qty Ordered when nothing is dispatched yet.
      const dispatched = Number(field(row, "ActualQty"));
      const ordered = Number(field(row, "Qty"));
      const quantity = dispatched > 0 ? dispatched : ordered > 0 ? ordered : undefined;
      lines.push(quantity === undefined ? { sku, copies: 1 } : { sku, quantity, copies: 1 });
    }
    return lines;
  }

  function sendToLabelmaker() {
    const lines = readLines();
    if (lines.length === 0) {
      alert("No product lines with a Code found on this order.");
      return;
    }
    const url = `${LABELMAKER_URL}#batch=${encodeURIComponent(JSON.stringify(lines))}`;
    const tab = window.open(url, TAB_NAME);
    if (!tab) alert("Pop-up blocked — allow pop-ups for go.cin7.com and try again.");
    else tab.focus();
  }

  function addButton() {
    const grid = document.getElementById("StockGrid");
    if (!grid || document.getElementById(BUTTON_ID)) return;
    const button = document.createElement("button");
    button.id = BUTTON_ID;
    button.type = "button"; // never submit Cin7's ASP.NET form
    button.textContent = "🏷 Bulk Print Labels";
    button.title = "Send every line's Code and Qty Dispatch to Labelmaker";
    Object.assign(button.style, {
      margin: "0 0 8px",
      padding: "8px 16px",
      background: "#0b3a75",
      color: "#fff",
      border: "0",
      borderRadius: "6px",
      fontWeight: "600",
      cursor: "pointer",
    });
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      sendToLabelmaker();
    });
    grid.parentNode.insertBefore(button, grid);
  }

  // Cin7 can build or rebuild the grid after load; keep the button present.
  addButton();
  new MutationObserver(addButton).observe(document.body, { childList: true, subtree: true });
})();
