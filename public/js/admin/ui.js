import { dateTime, escapeHtml, money } from "../lib/api.js";

export const STATUS_NAMES = { processing: "Processing", packed: "Packed", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled" };

export const badge = (kind, text = kind[0].toUpperCase() + kind.slice(1)) => `<span class="badge ${kind}">${text}</span>`;

export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "3 days ago", so an order that has waited too long stands out. */
export function ago(iso) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${plural(minutes, "minute")} ago`;
  if (minutes < 60 * 24) return `${plural(Math.floor(minutes / 60), "hour")} ago`;
  return `${plural(Math.floor(minutes / 1440), "day")} ago`;
}

let toastTimer;
export function toast(message) {
  const el = document.querySelector("#toast");
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 4000);
}

/** Runs an action with its button disabled, so a double click can't send it twice. */
export async function busy(button, action) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    await action();
  } finally {
    button.disabled = false;
  }
}

/**
 * Asks before something that matters. Resolves to null when dismissed, or to the typed values.
 * `html` and the field labels must already be safe; field values are escaped here.
 */
export function ask({ title, html = "", fields = [], confirm, danger = false, cancel = "Go back" }) {
  const dialog = document.querySelector("#ask");
  dialog.setAttribute("aria-label", title);
  dialog.innerHTML = `<form method="dialog" class="stack">
      <h2 style="margin:0">${escapeHtml(title)}</h2>
      ${html ? `<div>${html}</div>` : ""}
      ${fields
        .map((f) => `<label class="field">${f.label}<input name="${f.name}" value="${escapeHtml(f.value ?? "")}" ${f.attrs ?? ""}></label>`)
        .join("")}
      <div class="actions">
        ${confirm ? `<button class="primary" value="yes" ${danger ? 'style="background:var(--alert)"' : ""}>${escapeHtml(confirm)}</button>` : ""}
        <button class="secondary" value="no" type="button" data-dismiss>${escapeHtml(cancel)}</button>
      </div>
    </form>`;
  dialog.returnValue = "";
  dialog.querySelector("[data-dismiss]").onclick = () => dialog.close("no");
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.onclose = () =>
      resolve(dialog.returnValue === "yes" ? Object.fromEntries(new FormData(dialog.querySelector("form"))) : null);
  });
}

const parcel = (p) => `${escapeHtml(p.carrier)} ${escapeHtml(p.trackingNumber)}`;
const quoted = (text) => (text ? `: “${escapeHtml(text)}”` : "");
const signed = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

const SENTENCES = {
  "order.sample": () => "Sample order, added with the demo data",
  "order.placed": (d) => `Order placed for ${money(d.total)}`,
  "order.moved": (d) =>
    `Moved to ${d.to}${d.carrier ? ` with ${parcel(d)}` : ""}${d.unpaid ? ". Shipped before it was paid" : ""}`,
  "order.moved_back": (d) => `Moved back from ${d.from} to ${d.to}${quoted(d.reason)}`,
  "order.cancelled": (d) => `Cancelled, items back in stock${quoted(d.reason)}`,
  "order.payment": (d) => (d.refund ? "Refund recorded, marked unpaid" : `Marked ${d.to}`),
  "order.tracking": (d) => `Tracking changed from ${parcel(d.from)} to ${parcel(d.to)}`,
  "stock.opening": (d) => `Opening count ${d.stock}`,
  "stock.sold": (d) => `${signed(d.change)} sold, ${d.stock} left`,
  "stock.returned": (d) => `${signed(d.change)} from a cancelled order, now ${d.stock}`,
  "stock.restocked": (d) => `${signed(d.change)} arrived, now ${d.stock}${quoted(d.note)}`,
  "stock.corrected": (d) => `Count corrected by ${signed(d.change)}, now ${d.stock}${quoted(d.note)}`,
  "owner.signed_in": () => "Signed in",
  "owner.password_set": () => "Owner password changed",
};

/** `context`: "order" or "product" when the page already says which one it is about. */
export function historyHtml(entries, context) {
  if (!entries.length) return `<p class="muted">Nothing yet.</p>`;
  return `<ol class="history">${entries
    .map((h) => {
      const about = [
        context !== "order" && h.orderId ? `<a class="link" href="#/orders/${h.orderId}">${h.orderId}</a> ` : "",
        context !== "product" && h.productName ? `<strong>${escapeHtml(h.productName)}</strong> ` : "",
      ].join("");
      return `<li>${about}${SENTENCES[h.action]?.(h.detail) ?? escapeHtml(h.action)}<small>${dateTime(h.at)} · ${
        { owner: "You", shopper: "Shopper", system: "Setup" }[h.actor] ?? escapeHtml(h.actor)
      }</small></li>`;
    })
    .join("")}</ol>`;
}
