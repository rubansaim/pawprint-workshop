import { api } from "../lib/api.js";
import { orderHtml } from "./order.js";

export function renderTrack(root) {
  root.innerHTML = `
    <form class="panel stack">
      <h1>Track your order</h1>
      <p class="muted" style="margin:0">Enter the order number from your confirmation page and the email you used at checkout.</p>
      <label class="field">Order number <input name="orderNumber" placeholder="PW-1003" autocomplete="off" required></label>
      <label class="field">Email <input name="email" type="email" autocomplete="email" required></label>
      <p class="notice bad" role="alert"></p>
      <button class="primary" type="submit">Find my order</button>
    </form>
    <div data-result aria-live="polite" style="margin-top:20px"></div>`;

  const form = root.querySelector("form");
  const alert = form.querySelector("[role=alert]");
  const result = root.querySelector("[data-result]");
  const submit = form.querySelector("[type=submit]");
  form.onsubmit = async (e) => {
    e.preventDefault();
    alert.textContent = result.innerHTML = "";
    submit.disabled = true;
    try {
      const order = await api("/track", { method: "POST", body: Object.fromEntries(new FormData(form)) });
      result.innerHTML = `<div class="panel">${orderHtml(order)}</div>`;
      result.scrollIntoView({ block: "nearest" });
    } catch (error) {
      alert.textContent = error.message;
    }
    submit.disabled = false;
  };
}
