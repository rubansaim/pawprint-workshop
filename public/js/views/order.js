import { addressHtml, api, dateTime, escapeHtml, money } from "../lib/api.js";

const STEP_NAMES = { processing: "Order received", packed: "Packed", shipped: "Shipped", delivered: "Delivered" };
const HEADLINES = {
  processing: "We have your order and are getting it ready.",
  packed: "It's packed and waiting to be shipped.",
  shipped: "It's on its way.",
  delivered: "It's been delivered.",
  cancelled: "This order was cancelled.",
};

function stepsHtml(order) {
  const last = order.steps.findLastIndex((s) => s.at);
  return `<ol class="steps">${order.steps
    .map((s, n) => {
      const current = n === last && order.status !== "cancelled";
      return `<li class="${s.at ? "done" : ""} ${n < last ? "passed" : ""}" ${current ? 'aria-current="step"' : ""}>
        <strong>${STEP_NAMES[s.status]}</strong><span>${s.at ? dateTime(s.at) : "Not yet"}</span></li>`;
    })
    .join("")}</ol>`;
}

/** The shopper's view of an order, used by both the private link and the number-plus-email form. */
export function orderHtml(order) {
  const cancelled = order.status === "cancelled";
  const paid = order.paymentStatus === "paid";
  const payment = cancelled
    ? paid ? "We have your payment on record. The shop will arrange your refund with you." : "There's nothing to pay."
    : paid ? "Paid. Thank you!" : "Not paid yet. The shop will arrange payment with you.";
  return `
    <h2 style="margin-bottom:4px">Order ${escapeHtml(order.id)}</h2>
    <p style="margin:0">${HEADLINES[order.status]}${cancelled ? ` <span class="muted">${dateTime(order.cancelledAt)}</span>` : ""}</p>
    ${cancelled ? "" : stepsHtml(order)}
    ${order.trackingNumber
      ? `<p class="notice break"><strong>${escapeHtml(order.carrier)}</strong> tracking number <strong>${escapeHtml(order.trackingNumber)}</strong>
          ${order.trackingUrl ? `<br><a class="link" href="${escapeHtml(order.trackingUrl)}" target="_blank" rel="noopener noreferrer">See where the parcel is on ${escapeHtml(order.carrier)}</a>` : ""}</p>`
      : ""}
    <h3>Payment</h3><p>${payment}</p>
    <h3>${order.address ? "Shipping address" : "Shipping to"}</h3>
    <p class="break">${order.address ? addressHtml(order.address) : escapeHtml(order.city)}</p>
    <h3>Items</h3>
    <div class="stack" style="gap:6px">
      ${order.items.map((i) => `<div class="row"><span>${i.qty} × ${escapeHtml(i.name)}</span><span>${money(i.price * i.qty)}</span></div>`).join("")}
      <div class="row muted"><span>Shipping</span><span>${order.shipping ? money(order.shipping) : "Free"}</span></div>
      <div class="row price"><span>Total</span><span>${money(order.total)}</span></div>
    </div>`;
}

export async function renderOrder(root, { token, toast }) {
  const order = await api("/track", { method: "POST", body: { token: token || "-" } });
  const justPlaced = sessionStorage.justPlaced === token;
  delete sessionStorage.justPlaced;
  root.innerHTML = `
    <h1 tabindex="-1" style="margin-bottom:20px">${justPlaced ? "Thank you. Your order is in." : "Your order"}</h1>
    <div class="panel stack" style="margin-bottom:20px">
      <p class="notice">${justPlaced ? `<strong>Keep this page's link.</strong> We don't send emails yet, so it's how you check on your order. ` : "This page is your private order link. "}
        Anyone with the link can see this page. You can also look up <strong>${escapeHtml(order.id)}</strong> with your email under Track order.</p>
      <div><button class="secondary" data-copy type="button">Copy private link</button></div>
    </div>
    <div class="panel">${orderHtml(order)}</div>`;
  root.querySelector("h1").focus();
  root.querySelector("[data-copy]").onclick = () =>
    navigator.clipboard.writeText(location.href).then(
      () => toast("Link copied"),
      () => toast("Couldn't copy. Copy the address from your browser instead."),
    );
}
