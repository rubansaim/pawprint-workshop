import { addressHtml, dateTime, escapeHtml, money } from "../lib/api.js";
import { listAddress } from "./orders.js";
import { ask, badge, busy, historyHtml, STATUS_NAMES, toast } from "./ui.js";

const FLOW = ["processing", "packed", "shipped", "delivered"];

const trackingFields = (order) => [
  { name: "carrier", label: "Carrier", value: order.carrier, attrs: `required maxlength="60"` },
  { name: "trackingNumber", label: "Tracking number", value: order.trackingNumber, attrs: `required maxlength="60" autocomplete="off"` },
];

function nextStepHtml(order) {
  if (order.status === "packed") {
    return `<form class="stack" data-ship>
        <div class="pair">
          <label class="field">Carrier <input name="carrier" list="carriers" required maxlength="60" autocomplete="off"></label>
          <label class="field">Tracking number <input name="trackingNumber" required maxlength="60" autocomplete="off"></label>
        </div>
        <datalist id="carriers"><option>UPS<option>USPS<option>FedEx<option>DHL</datalist>
        <div><button class="primary" type="submit">Mark shipped</button></div>
      </form>`;
  }
  if (order.status === "processing") return `<button class="primary" data-act="packed">Mark packed</button>`;
  if (order.status === "shipped") return `<button class="primary" data-act="delivered">Mark delivered</button>`;
  return `<p class="muted" style="margin:0">${order.status === "delivered" ? "All done. Nothing left to do." : `Cancelled ${dateTime(order.cancelledAt)}. The items went back in stock.`}</p>`;
}

function html(order) {
  const cancelled = order.status === "cancelled";
  const paid = order.paymentStatus === "paid";
  const back = cancelled ? -1 : FLOW.indexOf(order.status) - 1;
  const payLabel = !paid ? "Mark paid" : cancelled ? "Refund given, mark unpaid" : "Mark unpaid";
  return `
    <p class="no-print" style="margin-top:0"><a class="link" href="${escapeHtml(listAddress)}">← Orders</a></p>
    <div class="head">
      <div><p class="slip-only"><strong>Pawprint Supply Co.</strong> packing slip</p><h1 tabindex="-1">${order.id}</h1>
        <p class="muted">Placed ${dateTime(order.placedAt)}</p></div>
      <div class="actions no-print">${badge(order.status)}${badge(order.paymentStatus)}<button class="secondary small" data-act="print">Print packing slip</button></div>
    </div>
    <div class="columns">
      <div>
        <section class="panel no-print"><h2>${cancelled || order.status === "delivered" ? STATUS_NAMES[order.status] : "Next step"}</h2>
          ${nextStepHtml(order)}
          ${order.trackingNumber
            ? `<p class="break ship" style="margin-bottom:0"><strong>${escapeHtml(order.carrier)}</strong> ${escapeHtml(order.trackingNumber)}
                ${order.trackingUrl ? ` · <a class="link" href="${escapeHtml(order.trackingUrl)}" target="_blank" rel="noopener noreferrer">See the parcel</a>` : ""}
                · <button class="link" data-act="tracking">Fix details</button></p>`
            : ""}
          ${back >= 0 || order.canCancel
            ? `<div class="actions ship">
                ${back >= 0 ? `<button class="secondary small" data-act="back" data-to="${FLOW[back]}">Move back to ${FLOW[back]}</button>` : ""}
                ${order.canCancel ? `<button class="secondary small danger" data-act="cancel">Cancel order</button>` : ""}
              </div>`
            : ""}
        </section>
        <section class="panel"><h2>Items</h2>
          <ul class="list">${order.items
            .map((i) => `<li><span><strong>${i.qty} ×</strong> ${escapeHtml(i.name)}</span><span class="no-print">${money(i.price * i.qty)}</span></li>`)
            .join("")}</ul>
          <div class="stack no-print" style="gap:6px;margin-top:16px">
            <div class="row muted"><span>Subtotal</span><span>${money(order.subtotal)}</span></div>
            <div class="row muted"><span>Shipping</span><span>${order.shipping ? money(order.shipping) : "Free"}</span></div>
            <div class="row price"><span>Total</span><span>${money(order.total)}</span></div>
          </div>
        </section>
      </div>
      <div>
        <section class="panel no-print"><h2>Payment</h2>
          <p style="margin-top:0">${
            cancelled
              ? paid ? "<strong>This cancelled order was paid.</strong> Give the money back, then record it here." : "Nothing owed."
              : paid ? "Paid." : `Waiting for ${money(order.total)}.`
          }</p>
          <button class="${paid ? "secondary" : "primary"} small" data-act="payment" data-to="${paid ? "unpaid" : "paid"}">${payLabel}</button>
        </section>
        <section class="panel"><h2>Ship to</h2><p class="break" style="margin:0">${addressHtml(order.address)}</p>
          <p class="no-print break" style="margin-bottom:0"><a class="link" href="mailto:${escapeHtml(encodeURIComponent(order.email))}?subject=${encodeURIComponent(`Your Pawprint Supply order ${order.id}`)}">${escapeHtml(order.email)}</a></p>
          <p class="no-print" style="margin-bottom:0"><button class="secondary small" data-act="link">Copy shopper's order link</button></p>
        </section>
        <section class="panel no-print"><h2>History</h2>${historyHtml(order.history, "order")}</section>
      </div>
    </div>`;
}

export async function renderOrder(root, { admin, id }) {
  let order = await admin(`/orders/${encodeURIComponent(id)}`);
  const draw = () => (root.innerHTML = html(order));
  draw();

  async function send(action, body, done) {
    try {
      order = await admin(`/orders/${order.id}/${action}`, { method: "POST", body: { version: order.version, ...body } });
      toast(done);
    } catch (error) {
      toast(error.message);
      if (!error.stale) return; // keep what was typed
      order = await admin(`/orders/${order.id}`).catch(() => order);
    }
    if (!root.isConnected) return;
    draw();
    root.querySelector("h1").focus();
  }

  const actions = {
    print: () => print(),
    link: () =>
      navigator.clipboard.writeText(`${location.origin}/#/order/${order.token}`).then(
        () => toast("Link copied. Anyone who has it can see this order."),
        () => toast("Couldn't copy the link in this browser."),
      ),
    packed: () => send("status", { to: "packed" }, `${order.id} marked packed`),
    delivered: () => send("status", { to: "delivered" }, `${order.id} marked delivered`),
    async payment({ to }) {
      if (to === "unpaid") {
        const sure = await ask({
          title: order.status === "cancelled" ? "Have you given the money back?" : `Mark ${order.id} unpaid?`,
          html: "The shopper sees this on their order page.",
          confirm: order.status === "cancelled" ? "Yes, it's refunded" : "Mark unpaid",
        });
        if (!sure) return;
      }
      await send("payment", { paymentStatus: to }, `${order.id} marked ${to}`);
    },
    async back({ to }) {
      const values = await ask({
        title: `Move ${order.id} back to ${to}?`,
        html: `Use this to fix a mistake. The shopper will see the order as ${to} again.${order.status === "shipped" ? " The tracking details will be removed." : ""}`,
        fields: [{ name: "reason", label: "What happened? (only you see this)", attrs: `required maxlength="200"` }],
        confirm: "Move back",
      });
      if (values) await send("status", { to, ...values }, `${order.id} moved back to ${to}`);
    },
    async cancel() {
      const values = await ask({
        title: `Cancel ${order.id}?`,
        html: `The items go back in stock. This can't be undone.${order.paymentStatus === "paid" ? " <strong>It was paid, so you'll need to give the money back.</strong>" : ""}`,
        fields: [{ name: "reason", label: "Reason (optional, only you see this)", attrs: `maxlength="200"` }],
        confirm: "Cancel this order",
        cancel: "Keep it",
        danger: true,
      });
      if (values) await send("cancel", values, `${order.id} cancelled, items back in stock`);
    },
    async tracking() {
      const values = await ask({ title: "Fix tracking details", fields: trackingFields(order), confirm: "Save" });
      if (values) await send("tracking", values, "Tracking details saved");
    },
  };

  root.onclick = (e) => {
    const button = e.target.closest("[data-act]");
    if (button) busy(button, () => actions[button.dataset.act](button.dataset));
  };
  root.onsubmit = (e) => {
    if (!e.target.matches("[data-ship]")) return;
    e.preventDefault();
    const parcel = Object.fromEntries(new FormData(e.target));
    busy(e.target.querySelector("[type=submit]"), async () => {
      const unpaid = order.paymentStatus === "unpaid";
      if (unpaid && !(await ask({
        title: "This order isn't paid",
        html: `${money(order.total)} is still owed. Once it ships you can't cancel it.`,
        confirm: "Ship it anyway",
        danger: true,
      }))) return;
      await send("status", { to: "shipped", ...parcel, confirmUnpaid: unpaid }, `${order.id} marked shipped`);
    });
  };
}
