import { escapeHtml, money } from "../lib/api.js";
import { ago, badge, busy, historyHtml, plural, toast } from "./ui.js";

const REFRESH_MS = 30_000;

const tile = (href, count, label) => `<a class="tile" href="${href}"><b>${count}</b>${label}</a>`;

const orderLine = (o, action) => `<li>
    <a href="#/orders/${o.id}"><strong>${o.id}</strong> ${escapeHtml(o.name)}
      <small>${plural(o.itemCount, "item")} · ${money(o.total)} · ordered ${ago(o.placedAt)}</small></a>
    <span class="actions" style="justify-content:flex-end">${o.paymentStatus === "unpaid" ? badge("unpaid") : ""}${action}</span>
  </li>`;

const step = (o, to, label) => `<button class="secondary small" data-move="${to}" data-id="${o.id}" data-version="${o.version}">${label}</button>`;

function queue(title, orders, total, view, action, empty) {
  return `<section class="panel"><div class="row"><h2>${title}</h2>${
    total > orders.length ? `<a class="link" href="#/orders?view=${view}">See all ${total}</a>` : ""
  }</div>${orders.length ? `<ul class="list">${orders.map((o) => orderLine(o, action(o))).join("")}</ul>` : `<p class="muted" style="margin:0">${empty}</p>`}</section>`;
}

export async function renderToday(root, { admin }) {
  let shown = "";

  async function draw() {
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const data = await admin(`/today?since=${midnight.toISOString()}`);
    // "3 minutes ago" goes stale, so the minute is part of what decides a redraw.
    const next = JSON.stringify(data) + Math.floor(Date.now() / 60_000);
    if (next === shown || !root.isConnected) return;
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const refocus = focused?.dataset.id ? `[data-id="${focused.dataset.id}"]` : focused?.getAttribute("href") ? `[href="${focused.getAttribute("href")}"]` : null;
    shown = next;
    const { counts } = data;
    root.innerHTML = `
      <div class="head"><div><h1>Today</h1>
        <p class="muted">${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · ${plural(data.today.orders, "new order")} today, ${money(data.today.total)}</p></div></div>
      <div class="tiles">
        ${tile("#/orders?view=processing", counts.processing, "to pack")}
        ${tile("#/orders?view=packed", counts.packed, "to ship")}
        ${tile("#/orders?view=shipped", counts.shipped, "on the way")}
        ${tile("#/orders?view=unpaid", counts.unpaid, "unpaid")}
        ${tile("#/stock", data.lowStock.length, "low or sold out")}
      </div>
      <div class="columns">
        <div>
          ${data.toRefund.length
            ? queue("Money to give back", data.toRefund, counts.refund, "refund", (o) => `<a class="secondary small" href="#/orders/${o.id}">Open</a>`, "")
            : ""}
          ${queue("To pack", data.toPack, counts.processing, "processing", (o) => step(o, "packed", "Mark packed"), "Nothing to pack.")}
          ${queue("To ship", data.toShip, counts.packed, "packed", (o) => `<a class="secondary small" href="#/orders/${o.id}">Add tracking</a>`, "Nothing waiting to ship.")}
          ${queue("On the way", data.onTheWay, counts.shipped, "shipped", (o) => step(o, "delivered", "Mark delivered"), "No parcels on the way.")}
        </div>
        <div>
          <section class="panel"><div class="row"><h2>Restock soon</h2><a class="link" href="#/stock">Stock</a></div>
            ${data.lowStock.length
              ? `<ul class="list">${data.lowStock.map((p) => `<li><span>${escapeHtml(p.name)}</span>${badge("low", p.stock ? `${p.stock} left` : "Sold out")}</li>`).join("")}</ul>`
              : `<p class="muted" style="margin:0">Everything is well stocked.</p>`}
          </section>
          <section class="panel"><h2>Latest changes</h2>${historyHtml(data.recent)}</section>
        </div>
      </div>`;
    if (refocus) root.querySelector(refocus)?.focus();
  }

  root.onclick = (e) => {
    const button = e.target.closest("[data-move]");
    if (!button) return;
    const { id, move, version } = button.dataset;
    busy(button, async () => {
      try {
        await admin(`/orders/${id}/status`, { method: "POST", body: { to: move, version: Number(version) } });
        toast(`${id} marked ${move}`);
      } catch (error) {
        toast(error.message);
      }
      await draw().catch(() => {});
    });
  };

  await draw();
  const timer = setInterval(() => {
    if (!root.isConnected) clearInterval(timer);
    else if (!document.hidden) draw().catch(() => {}); // the next try will catch up
  }, REFRESH_MS);
}
