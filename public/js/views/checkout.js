import { api, escapeHtml, money } from "../lib/api.js";
import { cartId } from "../lib/cart-id.js";
import { shortage, totalsHtml } from "./cart.js";

const field = (name, label, attrs = "", hint = "") => `
  <label class="field">${label}
    <input name="${name}" ${attrs}>
    ${hint ? `<small>${hint}</small>` : ""}
    <span class="problem" data-problem="${name}" id="problem-${name}"></span>
  </label>`;

export async function renderCheckout(root, { onChange }) {
  let cart = await api(`/cart/${cartId}`);
  onChange(cart);
  if (cart.items.length === 0) {
    root.innerHTML = `<div class="panel stack"><h1>Your cart is empty</h1><p><a class="primary" href="#/shop">Back to the shop</a></p></div>`;
    return;
  }
  // One key per visit to this page: clicking twice, or retrying after a dropped connection, can't order twice.
  const checkoutKey = crypto.randomUUID();

  root.innerHTML = `
    <h1 style="margin-bottom:24px">Checkout</h1>
    <div class="checkout">
      <form class="panel stack" novalidate>
        <h2 style="margin:0">Where should it go?</h2>
        ${field("name", "Full name", `autocomplete="name" required maxlength="100"`)}
        ${field("email", "Email", `type="email" autocomplete="email" required maxlength="200"`, "You'll need this to look up your order.")}
        ${field("line1", "Street address", `autocomplete="address-line1" required maxlength="200"`)}
        ${field("line2", "Apartment or unit (optional)", `autocomplete="address-line2" maxlength="200"`)}
        <div class="pair">
          ${field("city", "City", `autocomplete="address-level2" required maxlength="100"`)}
          ${field("region", "State or region (optional)", `autocomplete="address-level1" maxlength="100"`)}
          ${field("postcode", "Postal code", `autocomplete="postal-code" required maxlength="20"`)}
          ${field("country", "Country", `autocomplete="country-name" required maxlength="60"`)}
        </div>
        <p class="notice">You won't be charged now. We don't take cards online yet, so your order is placed as unpaid and the shop will arrange payment with you.</p>
        <p class="notice bad" role="alert"></p>
        <button class="primary" type="submit">Place order</button>
      </form>
      <section class="panel" aria-label="Order summary"></section>
    </div>`;

  const form = root.querySelector("form");
  const alert = form.querySelector("[role=alert]");
  const submit = form.querySelector("[type=submit]");
  let sending = false;

  function drawSummary() {
    root.querySelector("section").innerHTML = `
      <h2>Your order</h2>
      ${cart.items
        .map(
          (i) => `<div class="line" style="margin-bottom:10px"><div class="row"><span>${i.qty} × ${escapeHtml(i.name)}</span><span>${money(i.lineTotal)}</span></div>
            ${shortage(i) ? `<span class="short">${shortage(i)}</span>` : ""}</div>`,
        )
        .join("")}
      <div class="stack" style="gap:6px">${totalsHtml(cart)}</div>
      <p class="muted" style="margin-bottom:0">To change items, open your cart at the top of the page.</p>`;
    submit.disabled = sending || cart.items.length === 0 || cart.items.some(shortage);
    submit.textContent = sending ? "Placing your order…" : `Place order · ${money(cart.total)}`;
  }
  async function refreshCart() {
    cart = await api(`/cart/${cartId}`);
    onChange(cart);
    drawSummary();
  }
  function showProblems(fields = {}) {
    for (const input of form.elements) {
      if (!input.name) continue;
      const problem = fields[input.name] ?? "";
      form.querySelector(`[data-problem="${input.name}"]`).textContent = problem;
      input.setAttribute("aria-invalid", String(Boolean(problem)));
      input.setAttribute("aria-describedby", `problem-${input.name}`);
    }
    form.querySelector("[aria-invalid=true]")?.focus();
  }
  drawSummary();

  const onCartChanged = () => {
    if (!root.isConnected) return removeEventListener("cart-changed", onCartChanged);
    alert.textContent = "";
    refreshCart().catch((error) => (alert.textContent = error.message));
  };
  addEventListener("cart-changed", onCartChanged);

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
    sending = true;
    alert.textContent = "";
    showProblems();
    drawSummary();
    try {
      const order = await api("/orders", {
        method: "POST",
        body: { cartId, checkoutKey, expectedTotal: cart.total, customer: Object.fromEntries(new FormData(form)) },
      });
      onChange({ items: [] });
      sessionStorage.justPlaced = order.token;
      location.replace(`#/order/${order.token}`);
    } catch (error) {
      sending = false;
      alert.textContent = error.message;
      showProblems(error.fields);
      if (error.status === 409) await refreshCart().catch(() => {});
      drawSummary();
    }
  };
}
