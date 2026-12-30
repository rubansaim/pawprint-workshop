import { dateTime, escapeHtml, money } from "../lib/api.js";
import { badge, plural } from "./ui.js";

const VIEWS = [
  ["all", "All"],
  ["processing", "To pack"],
  ["packed", "To ship"],
  ["shipped", "On the way"],
  ["delivered", "Delivered"],
  ["cancelled", "Cancelled"],
  ["unpaid", "Unpaid"],
  ["refund", "To refund"],
];

/** The list as last seen, so "← Orders" goes back to the same filter and search. */
export let listAddress = "#/orders";

export async function renderOrders(root, { admin, query }) {
  const state = { view: query.get("view") ?? "all", q: query.get("q") ?? "", page: query.get("page") ?? "1" };
  root.innerHTML = `
    <div class="head"><div><h1>Orders</h1><p class="muted" data-total role="status"></p></div>
      <input class="search" type="search" aria-label="Search orders" placeholder="Number, name, email or tracking" value="${escapeHtml(state.q)}"></div>
    <div class="chips"></div><div data-list></div>`;

  let latest = 0;
  async function draw() {
    const mine = ++latest;
    listAddress = `#/orders?${new URLSearchParams(state)}`;
    const data = await admin(`/orders?${new URLSearchParams(state)}`);
    if (mine !== latest || !root.isConnected) return; // a newer search has started
    root.querySelector("[data-total]").textContent = `${plural(data.total, "order")}${state.q ? ` matching “${state.q}”` : ""}`;
    root.querySelector(".chips").innerHTML = VIEWS.map(
      ([view, label]) => `<button class="chip" data-view="${view}" aria-pressed="${view === state.view}">${label}<b>${data.counts[view]}</b></button>`,
    ).join("");
    root.querySelector("[data-list]").innerHTML = data.orders.length
      ? `<table class="orders"><thead><tr><th>Order</th><th>Placed</th><th>Customer</th><th>Status</th><th>Payment</th><th class="number">Items</th><th class="number">Total</th></tr></thead>
          <tbody>${data.orders
            .map(
              (o) => `<tr><td><a href="#/orders/${o.id}">${o.id}</a></td><td data-label="Placed">${dateTime(o.placedAt)}</td>
                <td data-label="Customer"><span class="break">${escapeHtml(o.name)}<br><small class="muted">${escapeHtml(o.email)}</small></span></td>
                <td data-label="Status">${badge(o.status)}</td><td data-label="Payment">${badge(o.paymentStatus)}</td>
                <td data-label="Items" class="number">${o.itemCount}</td><td data-label="Total" class="number">${money(o.total)}</td></tr>`,
            )
            .join("")}</tbody></table>
          ${data.pages > 1
            ? `<div class="pager"><button class="secondary small" data-page="${data.page - 1}" ${data.page <= 1 ? "disabled" : ""}>Newer</button>
                Page ${data.page} of ${data.pages}<button class="secondary small" data-page="${data.page + 1}" ${data.page >= data.pages ? "disabled" : ""}>Older</button></div>`
            : ""}`
      : `<p class="panel muted">No orders here.</p>`;
  }

  /** Keeps the address in step without adding history entries, so Back from an order returns to this list. */
  async function change(next) {
    Object.assign(state, { page: "1" }, next);
    try {
      const drawn = draw();
      history.replaceState(null, "", listAddress);
      await drawn;
    } catch (error) {
      if (root.isConnected) root.querySelector("[data-list]").innerHTML = `<p class="notice bad">${escapeHtml(error.message)}</p>`;
    }
  }

  root.querySelector(".search").oninput = (e) => change({ q: e.target.value });
  root.onclick = async (e) => {
    const chip = e.target.closest("[data-view]");
    const pager = e.target.closest("[data-page]");
    if (chip) {
      await change({ view: chip.dataset.view });
      root.querySelector(`[data-view="${state.view}"]`)?.focus();
    }
    if (pager) {
      await change({ page: pager.dataset.page });
      scrollTo(0, 0);
    }
  };
  await draw();
}
