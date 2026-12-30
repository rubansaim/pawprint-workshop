import { escapeHtml } from "../lib/api.js";
import { artFor } from "../lib/art.js";
import { ask, badge, busy, historyHtml, toast } from "./ui.js";

const row = (p) => `<tr class="stock-row" data-id="${p.id}">
    <td><div class="product"><span class="stock-art" style="background:${p.tint}">${artFor(p)}</span>
      <span><strong>${escapeHtml(p.name)}</strong><br><small class="muted">${escapeHtml(p.species)} · ${escapeHtml(p.category)}</small></span></div></td>
    <td data-label="For sale" class="number"><span>${p.low ? `${badge("low", p.stock ? "Low" : "Sold out")} ` : ""}<b>${p.stock}</b></span></td>
    <td data-label="Set aside" class="number">${p.setAside}</td>
    <td><form class="restock">
      <input name="qty" type="number" min="1" max="10000" step="1" inputmode="numeric" required aria-label="How many ${escapeHtml(p.name)} arrived" placeholder="Qty">
      <button class="primary small" type="submit">Add stock</button>
      <button class="secondary small" type="button" data-act="correct" aria-label="Correct the count of ${escapeHtml(p.name)}">Correct</button>
      <button class="secondary small" type="button" data-act="history" aria-label="History of ${escapeHtml(p.name)}">History</button>
    </form></td>
  </tr>`;

export async function renderStock(root, { admin }) {
  let products = [];
  root.innerHTML = `
    <div class="head"><div><h1>Stock</h1>
      <p class="muted">“For sale” is what shoppers can buy now. “Set aside” is sold but not shipped yet, and is already taken off.</p></div>
      <button class="chip" data-low aria-pressed="false">Low or sold out only</button></div>
    <table><thead><tr><th>Product</th><th class="number">For sale</th><th class="number">Set aside</th><th class="number">A delivery arrived</th></tr></thead><tbody></tbody></table>`;
  const lowOnly = root.querySelector("[data-low]");

  /** Redraws the table but keeps quantities typed for other products. */
  async function draw(finishedId) {
    products = await admin("/stock");
    if (!root.isConnected) return;
    const typed = [...root.querySelectorAll("tr[data-id]")].map((tr) => [tr.dataset.id, tr.querySelector("input").value]);
    const shown = products.filter((p) => p.low || lowOnly.getAttribute("aria-pressed") === "false");
    root.querySelector("tbody").innerHTML = shown.map(row).join("") || `<tr><td colspan="4" class="muted">Everything is well stocked.</td></tr>`;
    for (const [id, value] of typed) {
      const input = root.querySelector(`tr[data-id="${id}"] input`);
      if (input && id !== finishedId) input.value = value;
    }
    if (finishedId) root.querySelector(`tr[data-id="${finishedId}"] input`)?.focus();
  }

  async function send(id, action, body, message) {
    try {
      const product = await admin(`/stock/${id}/${action}`, { method: "POST", body });
      toast(message(product));
      await draw(id);
    } catch (error) {
      toast(error.message);
      if (error.status === 409) await draw(id).catch(() => {});
    }
  }

  root.onsubmit = (e) => {
    e.preventDefault();
    const { id } = e.target.closest("tr").dataset;
    const qty = e.target.elements.qty.valueAsNumber;
    busy(e.target.querySelector("[type=submit]"), () =>
      send(id, "restock", { qty }, (p) => `Added ${qty}. ${p.name}: ${p.stock} for sale.`),
    );
  };

  root.onclick = (e) => {
    if (e.target.closest("[data-low]")) {
      lowOnly.setAttribute("aria-pressed", String(lowOnly.getAttribute("aria-pressed") === "false"));
      draw().catch((error) => toast(error.message));
      return;
    }
    const button = e.target.closest("[data-act]");
    if (!button) return;
    const product = products.find((p) => p.id === button.closest("tr").dataset.id);
    busy(button, async () => {
      if (button.dataset.act === "history") {
        try {
          const entries = await admin(`/stock/${product.id}/history`);
          await ask({ title: product.name, html: historyHtml(entries, "product"), cancel: "Close" });
        } catch (error) {
          toast(error.message);
        }
        return;
      }
      const values = await ask({
        title: `Correct ${product.name}`,
        html: `Use this after counting, or when something is damaged or lost.${product.setAside ? ` <strong>Leave out the ${product.setAside} set aside for open orders.</strong>` : ""}`,
        fields: [
          { name: "stock", label: "How many are for sale?", value: product.stock, attrs: `type="number" min="0" max="100000" step="1" inputmode="numeric" required` },
          { name: "note", label: "Why? (optional)", attrs: `maxlength="200"` },
        ],
        confirm: "Save count",
      });
      if (!values) return;
      await send(product.id, "correct", { stock: Number(values.stock), expected: product.stock, note: values.note }, (p) => `${p.name}: ${p.stock} for sale.`);
    });
  };

  await draw();
}
